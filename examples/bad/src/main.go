package main

import "os"

func main() {
	region := os.Getenv("MISSING_GO")
	_ = region
}
