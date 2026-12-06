#!/usr/bin/env python3
"""End-to-end loopback pull benchmark, including validator and atomic publish."""
import argparse
import json
import os
from pathlib import Path
import pwd
import re
import shutil
import socket
import subprocess
import tempfile
import time
from ssh_transfer import ROOT, rrd_update, run


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--rrdtool', default='rrdtool')
    ap.add_argument('--go', default='go')
    ap.add_argument('--rows', type=int, default=131072)
    ap.add_argument('--files', type=int, default=2)
    ap.add_argument('--repeats', type=int, default=3)
    args = ap.parse_args()
    if args.rows < 2 or args.files < 1 or args.repeats < 1:
        ap.error('invalid sample size')
    with tempfile.TemporaryDirectory(prefix='smokeping-pull-bench-') as tmp:
        root = Path(tmp); config = root/'config'; data = root/'data'; config.mkdir(); (data/'group').mkdir(parents=True)
        config_values = {'Database': f'step = 300\npings = 2\nAVERAGE 0.5 1 {args.rows}\n', 'General': 'display_name = Master\n', 'Slaves': '+ agent\ndisplay_name = Agent\n', 'Targets': '+ group\n++ target0\nhost = example.test\n', 'Presentation': '+ overview\nrange = 10h\n'}
        for name, content in config_values.items(): (config/name).write_text(content)
        files = [data/'group'/f'target{i}.rrd' for i in range(args.files)]
        start = 1700000100
        for path in files:
            run(args.rrdtool, 'create', str(path), '--start', str(start-300), '--step', '300', 'DS:median:GAUGE:600:U:U', f'RRA:AVERAGE:0.5:1:{args.rows}')
        rrd_update(args.rrdtool, files, start, args.rows)
        olddir = root/'old'; olddir.mkdir()
        archive = subprocess.Popen(['git', 'archive', '90dc0ec5a101eb0f23500b9866a0f7c17a06c98a'], cwd=ROOT, stdout=subprocess.PIPE)
        run('tar', '-xf', '-', '-C', str(olddir), stdin=archive.stdout); archive.stdout.close()
        if archive.wait(): raise RuntimeError('git archive failed')
        oldbin, newbin, validator = root/'old-sync', root/'new-sync', root/'reader'
        run(args.go, 'build', '-buildvcs=false', '-o', str(oldbin), './cmd/smokeping-sync', cwd=olddir)
        run(args.go, 'build', '-buildvcs=false', '-o', str(newbin), './cmd/smokeping-sync', cwd=ROOT)
        run(args.go, 'build', '-buildvcs=false', '-o', str(validator), './cmd/smokeping-reader', cwd=ROOT)
        host, client = root/'host', root/'client'
        for key in (host, client): run('ssh-keygen', '-q', '-t', 'ed25519', '-N', '', '-f', str(key))
        shutil.copyfile(str(client)+'.pub', root/'authorized')
        sock = socket.socket(); sock.bind(('127.0.0.1', 0)); port = sock.getsockname()[1]; sock.close()
        conf = root/'sshd_config'; conf.write_text(f'Port {port}\nListenAddress 127.0.0.1\nHostKey {host}\nPidFile {root}/pid\nAuthorizedKeysFile {root}/authorized\nStrictModes no\nPasswordAuthentication no\nKbdInteractiveAuthentication no\nUsePAM no\n')
        server = subprocess.Popen([shutil.which('sshd') or '/usr/sbin/sshd', '-D', '-e', '-f', str(conf)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        wrapperdir = root/'bin'; wrapperdir.mkdir(); sshwrapper = wrapperdir/'ssh'
        sshwrapper.write_text(f'''#!/bin/sh
exec /usr/bin/ssh -F /dev/null -v -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o IdentitiesOnly=yes -i {client} -p {port} -o Compression="$BENCH_SSH_COMPRESSION" "$@" 2>> "$BENCH_SSH_LOG"
'''); sshwrapper.chmod(0o755)
        meter = root/'meter'; meter.write_text('''#!/usr/bin/env python3
import os,sys,time
pid=os.fork()
if not pid: os.execvp(sys.argv[1],sys.argv[1:])
written=-1
while True:
    try:
        fields=dict(line.split(':',1) for line in open('/proc/%d/io' % pid))
        written=max(written,int(fields['write_bytes']))
    except (OSError,KeyError,ProcessLookupError): pass
    if os.waitid(os.P_PID,pid,os.WEXITED|os.WNOHANG|os.WNOWAIT) is not None: break
    time.sleep(.001)
_,status,usage=os.wait4(pid,0)
print('BENCH_PULL',usage.ru_utime+usage.ru_stime,usage.ru_maxrss,written,file=sys.stderr,flush=True)
os._exit(os.waitstatus_to_exitcode(status))
'''); meter.chmod(0o755)
        hostarg = f'{pwd.getpwuid(os.getuid()).pw_name}@127.0.0.1'
        variants = [('old_plain',oldbin,'no',False),('old_ssh',oldbin,'yes',False),('gzip',newbin,'no',True),('delta_gzip',newbin,'no',False)]
        env = os.environ.copy(); env['PATH'] = str(wrapperdir)+os.pathsep+env.get('PATH','')
        print(json.dumps({'files':args.files,'rows':args.rows,'rrd_bytes':sum(p.stat().st_size for p in files),'repeats':args.repeats}),flush=True)
        try:
            time.sleep(.3)
            if server.poll() is not None: raise RuntimeError('local sshd failed')
            for label,binary,compression,no_delta in variants:
                dest = root/('base-'+label); logfile = root/'ssh.log'; env['BENCH_SSH_LOG']=str(logfile); env['BENCH_SSH_COMPRESSION']=compression
                cmd = [str(binary),'pull','--host',hostarg,'--remote-helper',str(binary),'--config-dir',str(config),'--data-dir',str(data),'--destination',str(dest),'--validator',str(validator),'--attempts','1','--accept-writer-lock-conflicts']
                if no_delta: cmd.append('--no-delta')
                run(*cmd,env=env,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
            for label, client_binary, source_binary in [('old_pull_new_source', oldbin, newbin), ('new_pull_old_source', newbin, oldbin)]:
                env['BENCH_SSH_COMPRESSION'] = 'no'
                env['BENCH_SSH_LOG'] = str(root / ('ssh-' + label))
                destination = root / label
                cross = [str(client_binary), 'pull', '--host', hostarg, '--remote-helper', str(source_binary), '--config-dir', str(config), '--data-dir', str(data), '--destination', str(destination), '--validator', str(validator), '--attempts', '1', '--accept-writer-lock-conflicts']
                run(*cross, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
            rrd_update(args.rrdtool, files, start+300*args.rows, 1)
            for label, client_binary, source_binary in [('old_pull_new_source', oldbin, newbin), ('new_pull_old_source', newbin, oldbin)]:
                env['BENCH_SSH_COMPRESSION'] = 'no'
                env['BENCH_SSH_LOG'] = str(root / ('ssh-' + label))
                destination = root / label
                cross = [str(client_binary), 'pull', '--host', hostarg, '--remote-helper', str(source_binary), '--config-dir', str(config), '--data-dir', str(data), '--destination', str(destination), '--validator', str(validator), '--attempts', '1', '--accept-writer-lock-conflicts']
                run(*cross, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
                for path in files:
                    if (destination / 'current' / 'data' / 'group' / path.name).read_bytes() != path.read_bytes():
                        raise RuntimeError('version mismatch reconstruction failed')
                print(json.dumps({'compatibility': label, 'result': 'passed'}), flush=True)

            for label,binary,compression,no_delta in variants:
                env['BENCH_SSH_COMPRESSION']=compression
                for rep in range(args.repeats):
                    dest = root/('run-'+label+'-'+str(rep)); shutil.copytree(root/('base-'+label),dest,symlinks=True)
                    logfile=root/('ssh-'+label+'-'+str(rep)); env['BENCH_SSH_LOG']=str(logfile)
                    cmd=[str(meter),str(binary),'pull','--host',hostarg,'--remote-helper',str(binary),'--config-dir',str(config),'--data-dir',str(data),'--destination',str(dest),'--validator',str(validator),'--attempts','1','--accept-writer-lock-conflicts']
                    if no_delta: cmd.append('--no-delta')
                    begin=time.monotonic(); result=run(*cmd,env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
                    resource=re.search(r'BENCH_PULL ([0-9.]+) (\d+) (-?\d+)',result.stderr)
                    ssh=re.search(r'Transferred: sent (\d+), received (\d+) bytes',logfile.read_text())
                    if not resource or not ssh: raise RuntimeError('missing counters')
                    metrics=dict(re.findall(r'(baseline_bytes|application_bytes|tar_bytes|rrd_bytes|reused_bytes|delta_reused_bytes|delta_hit_ratio|delta_files)=([0-9.]+)',result.stderr))
                    for path in files:
                        actual=dest/'current'/'data'/'group'/path.name
                        if actual.read_bytes()!=path.read_bytes(): raise RuntimeError('pull reconstruction mismatch')
                    print(json.dumps({'variant':label,'repeat':rep+1,'pull_cpu_seconds':float(resource[1]),'pull_peak_rss_kib':int(resource[2]),'pull_write_bytes':int(resource[3]),'ssh_sent_bytes':int(ssh[1]),'ssh_received_bytes':int(ssh[2]),'elapsed_seconds':round(time.monotonic()-begin,4),'transfer':metrics}),flush=True)
        finally:
            server.terminate(); server.wait()

if __name__ == '__main__': main()
