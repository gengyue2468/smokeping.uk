package main

import (
	"fmt"
	"os"

	"github.com/gengyue2468/smokeping.uk/internal/syncer"
)

func main() {
	if err := syncer.Run(os.Args[1:], os.Stdin, os.Stdout); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
