#!/usr/bin/env python3
"""Loopback-only SSH snapshot source benchmark; see docs/ssh-benchmark.md."""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import socket
import subprocess
import tempfile
import time
import pwd
import shlex

ROOT = Path(__file__).resolve().parents[1]
BLOCK = 65536

def run(*args, **kw):
    return subprocess.run(args, check=True, **kw)

def rrd_update(rrdtool, files, start, count):
    commands = []
    for path in files:
        for index in range(count):
            timestamp = start + 300 * index
            commands.append(f'update {path} {timestamp}:{10 + (index % 100) / 10}\n')
    result = run(rrdtool, '-', input=''.join(commands), text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if 'ERROR' in result.stdout:
        raise RuntimeError(result.stdout)

def baseline(data, delta, gzip):
    result = {}
    for path in sorted(data.rglob('*.rrd')):
        content = path.read_bytes()
        name = path.relative_to(data).as_posix()
        result[name] = hashlib.sha256(content).hexdigest()
        if delta:
            blocks = b''.join(hashlib.sha256(content[i:i+BLOCK]).digest() for i in range(0, len(content), BLOCK))
            result['\x01delta/' + name] = base64.b64encode(len(content).to_bytes(8, 'big') + blocks).decode()
    if gzip:
        result['\x01compression'] = 'gzip-v1'
    return json.dumps(result, separators=(',', ':')).encode()

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--rrdtool', default='rrdtool')
    parser.add_argument('--go', default='go')
    parser.add_argument('--repeats', type=int, default=3)
    parser.add_argument('--files', type=int, default=8)
    parser.add_argument('--rows', type=int, default=8192)
    args = parser.parse_args()
    if args.repeats < 1 or args.files < 1 or args.rows < 2:
        parser.error('repeats and files must be positive, rows at least 2')
    with tempfile.TemporaryDirectory(prefix='smokeping-ssh-bench-') as tmp:
        root = Path(tmp); config = root/'config'; data = root/'data'; olddata = root/'old-data'
        config.mkdir(); (data/'group').mkdir(parents=True)
        config_values = {'Database': 'step = 300\npings = 2\nAVERAGE 0.5 1 8192\n', 'General': 'display_name = Master\n', 'Slaves': '+ agent\ndisplay_name = Agent\n', 'Targets': '+ group\n++ target\nhost = example.test\n', 'Presentation': '+ overview\nrange = 10h\n'}
        for name, content in config_values.items(): (config/name).write_text(content)
        files = [data/'group'/f'target{i}.rrd' for i in range(args.files)]
        start = 1700000100
        for path in files:
            run(args.rrdtool, 'create', str(path), '--start', str(start-300), '--step', '300', 'DS:value:GAUGE:600:U:U', f'RRA:AVERAGE:0.5:1:{args.rows}')
        rrd_update(args.rrdtool, files, start, args.rows)
        shutil.copytree(data, olddata)
        olddir = root/'old'; olddir.mkdir()
        archive = subprocess.Popen(['git', 'archive', '90dc0ec5a101eb0f23500b9866a0f7c17a06c98a'], cwd=ROOT, stdout=subprocess.PIPE)
        run('tar', '-xf', '-', '-C', str(olddir), stdin=archive.stdout)
        archive.stdout.close()
        if archive.wait(): raise RuntimeError('git archive failed')
        oldbin, newbin = root/'old-sync', root/'new-sync'
        run(args.go, 'build', '-buildvcs=false', '-o', str(oldbin), './cmd/smokeping-sync', cwd=olddir)
        run(args.go, 'build', '-buildvcs=false', '-o', str(newbin), './cmd/smokeping-sync', cwd=ROOT)
        wrapper = root/'measure'
        wrapper.write_text("""#!/usr/bin/env python3
import os, sys
label = sys.argv[1]
pid = os.fork()
if pid == 0:
    os.execvp(sys.argv[2], sys.argv[2:])
_, status, usage = os.wait4(pid, 0)
print('BENCH_RESOURCE', label, usage.ru_utime + usage.ru_stime, usage.ru_maxrss, file=sys.stderr, flush=True)
os._exit(os.waitstatus_to_exitcode(status))
""")
        wrapper.chmod(0o755)
        host, client = root/'host', root/'client'
        for key in (host, client): run('ssh-keygen', '-q', '-t', 'ed25519', '-N', '', '-f', str(key))
        shutil.copyfile(str(client)+'.pub', root/'authorized')
        sock = socket.socket(); sock.bind(('127.0.0.1', 0)); port = sock.getsockname()[1]; sock.close()
        sshd_config = root/'sshd_config'
        sshd_config.write_text(f'Port {port}\nListenAddress 127.0.0.1\nHostKey {host}\nPidFile {root}/pid\nAuthorizedKeysFile {root}/authorized\nStrictModes no\nPasswordAuthentication no\nKbdInteractiveAuthentication no\nUsePAM no\n')
        server = subprocess.Popen([shutil.which('sshd') or '/usr/sbin/sshd', '-D', '-e', '-f', str(sshd_config)], stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        try:
            time.sleep(.3)
            if server.poll() is not None: raise RuntimeError(server.stderr.read().decode())
            ssh = ['ssh', '-F', '/dev/null', '-v', '-o', 'StrictHostKeyChecking=no', '-o', 'UserKnownHostsFile=/dev/null', '-o', 'IdentitiesOnly=yes', '-i', str(client), '-p', str(port)]
            variants = [('old_plain',oldbin,False,False),('old_ssh',oldbin,True,False),('gzip',newbin,False,False),('delta_gzip',newbin,False,True)]
            print(json.dumps({'files':args.files,'rows':args.rows,'rrd_bytes':sum(p.stat().st_size for p in files),'repeats':args.repeats,'note':'source stream only; no mirror reconstruction'}), flush=True)
            for scenario in ('first','unchanged','few_updates','full_rotation'):
                if scenario == 'few_updates': rrd_update(args.rrdtool, files, start+300*args.rows, 1)
                if scenario == 'full_rotation': rrd_update(args.rrdtool, files, start+300*(args.rows+1), args.rows)
                for label, binary, ssh_compress, delta in variants:
                    payload = b'{}' if scenario == 'first' else baseline(olddata, delta, label in ('gzip','delta_gzip'))
                    if scenario == 'first' and label in ('gzip','delta_gzip'): payload = json.dumps({'\x01compression':'gzip-v1'}).encode()
                    command = shlex.join([str(wrapper), 'source', str(binary), 'source', '--config-dir', str(config), '--data-dir', str(data)])
                    for repeat in range(args.repeats):
                        cmd = ssh+['-o',f'Compression={"yes" if ssh_compress else "no"}',f'{pwd.getpwuid(os.getuid()).pw_name}@127.0.0.1',command]
                        begin = time.monotonic()
                        process = subprocess.Popen([str(wrapper), 'ssh-client'] + cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
                        output, stderr = process.communicate(payload)
                        if process.returncode: raise RuntimeError(stderr.decode())
                        match = re.search(rb'Transferred: sent (\d+), received (\d+) bytes', stderr)
                        if not match: raise RuntimeError('missing SSH transfer counters')
                        resources = {name.decode(): (float(cpu), int(rss)) for name, cpu, rss in re.findall(rb'BENCH_RESOURCE (source|ssh-client) ([0-9.]+) ([0-9]+)', stderr)}
                        if len(resources) != 2: raise RuntimeError('missing process resource data: '+stderr.decode())
                        print(json.dumps({'source_cpu_seconds':resources['source'][0], 'source_peak_rss_kib':resources['source'][1], 'ssh_client_cpu_seconds':resources['ssh-client'][0], 'ssh_client_peak_rss_kib':resources['ssh-client'][1], 'scenario':scenario,'variant':label,'repeat':repeat+1,'baseline_bytes':len(payload),'application_bytes':len(output),'ssh_sent_bytes':int(match[1]),'ssh_received_bytes':int(match[2]),'elapsed_seconds':round(time.monotonic()-begin,4)}),flush=True)
        finally:
            server.terminate(); server.wait()

if __name__ == '__main__': main()
