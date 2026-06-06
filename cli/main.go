package main

import (
	"bytes"
	"encoding/json"
	"flag"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

type Options struct {
	Agent    string
	Event    string
	Duration *int
	Marker   string
}

type EventPayload struct {
	Agent    string `json:"agent"`
	Event    string `json:"event"`
	Duration *int   `json:"duration,omitempty"`
}

func main() {
	client := &http.Client{Timeout: 800 * time.Millisecond}
	_ = run(os.Args[1:], client)
}

func parseArgs(args []string) (Options, error) {
	fs := flag.NewFlagSet("desktop-pet-hook", flag.ContinueOnError)
	fs.SetOutput(bytes.NewBuffer(nil))

	var options Options
	var durationText string

	fs.StringVar(&options.Agent, "agent", "", "agent name")
	fs.StringVar(&options.Event, "event", "", "event name")
	fs.StringVar(&durationText, "duration", "", "duration in milliseconds")
	fs.StringVar(&options.Marker, "marker", "", "hook marker")

	if err := fs.Parse(args); err != nil {
		return Options{}, err
	}

	if options.Agent != "claude-code" && options.Agent != "codex" {
		return Options{}, fmt.Errorf("invalid agent")
	}

	switch options.Event {
	case "tool.before", "tool.after", "session.end", "session.error", "session.waiting", "user.prompt":
	default:
		return Options{}, fmt.Errorf("invalid event")
	}

	if durationText != "" {
		duration, err := strconv.Atoi(durationText)
		if err != nil {
			return Options{}, fmt.Errorf("invalid duration")
		}
		options.Duration = &duration
	}

	return options, nil
}

func run(args []string, client *http.Client) error {
	options, err := parseArgs(args)
	if err != nil {
		return nil
	}

	home, err := os.UserHomeDir()
	if err != nil {
		return nil
	}

	dir := filepath.Join(home, ".mypet")
	tokenBytes, err := os.ReadFile(filepath.Join(dir, "token"))
	if err != nil {
		return nil
	}

	portBytes, err := os.ReadFile(filepath.Join(dir, "port"))
	if err != nil {
		return nil
	}

	token := strings.TrimSpace(string(tokenBytes))
	port := strings.TrimSpace(string(portBytes))
	if token == "" || port == "" {
		return nil
	}

	payload := EventPayload{
		Agent:    options.Agent,
		Event:    options.Event,
		Duration: options.Duration,
	}

	body, err := json.Marshal(payload)
	if err != nil {
		return nil
	}

	request, err := http.NewRequest(http.MethodPost, "http://127.0.0.1:"+port+"/v1/events", bytes.NewReader(body))
	if err != nil {
		return nil
	}
	request.Header.Set("Content-Type", "application/json")
	request.Header.Set("X-Mypet-Token", token)

	response, err := client.Do(request)
	if err != nil {
		return nil
	}
	defer response.Body.Close()

	return nil
}
