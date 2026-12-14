package main

import "os"

func main() {
	apiKey := os.Getenv("API_KEY")
	_ = apiKey
}
