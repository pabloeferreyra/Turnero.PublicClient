package main

import (
	"bytes"
	"crypto/tls"
	"encoding/json"
	"html/template"
	"io"
	"log"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"
)

type apiError struct {
	Error string `json:"error"`
	Detail string `json:"detail"`
}

var (
	pages   *template.Template
	apiBase = strings.TrimRight(apiURL(), "/")
	client  = apiClient()
)

func apiClient() *http.Client {
	transport := http.DefaultTransport.(*http.Transport).Clone()
	if strings.EqualFold(strings.TrimSpace(os.Getenv("TURNERO_ALLOW_INSECURE_TLS")), "true") {
		transport.TLSClientConfig = &tls.Config{InsecureSkipVerify: true} // Development-only option.
	}
	return &http.Client{Transport: transport, Timeout: 15 * time.Second}
}

func apiURL() string {
	if value := strings.TrimSpace(os.Getenv("TURNERO_API_URL")); value != "" {
		return value
	}
	return strings.TrimRight(strings.TrimSpace(os.Getenv("VITE_TURNERO_API_URL")), "/")
}

func main() {
	var err error
	pages, err = template.ParseFiles("templates/index.html")
	if err != nil {
		log.Fatal(err)
	}

	mux := http.NewServeMux()
	mux.Handle("/static/", http.StripPrefix("/static/", http.FileServer(http.Dir("static"))))
	mux.HandleFunc("/", index)
	mux.HandleFunc("/api/public/turns/medics", proxyMedics)
	mux.HandleFunc("/api/public/turns/availability", proxyAvailability)
	mux.HandleFunc("/api/public/turns", proxyCreateTurn)

	address := ":" + envOr("PORT", "8080")
	log.Printf("Turnero Public Client listening on %s", address)
	log.Fatal(http.ListenAndServe(address, mux))
}

func envOr(key, fallback string) string {
	if value := strings.TrimSpace(os.Getenv(key)); value != "" {
		return value
	}
	return fallback
}

func index(w http.ResponseWriter, r *http.Request) {
	if r.URL.Path != "/" {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	if err := pages.Execute(w, nil); err != nil {
		http.Error(w, "No se pudo cargar la página", http.StatusInternalServerError)
	}
}

func proxyMedics(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		methodNotAllowed(w)
		return
	}
	proxyJSON(w, r, http.MethodGet, "/api/public/turns/medics", nil)
}

func proxyAvailability(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		methodNotAllowed(w)
		return
	}
	medicID := r.URL.Query().Get("medicId")
	date := r.URL.Query().Get("date")
	if medicID == "" || date == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Debes seleccionar profesional y fecha."})
		return
	}
	query := url.Values{"medicId": {medicID}, "date": {date}}
	proxyJSON(w, r, http.MethodGet, "/api/public/turns/availability?"+query.Encode(), nil)
}

func proxyCreateTurn(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		methodNotAllowed(w)
		return
	}
	if r.Header.Get("Content-Type") != "" && !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") {
		writeJSON(w, http.StatusUnsupportedMediaType, map[string]string{"error": "La solicitud debe usar JSON."})
		return
	}

	body, err := io.ReadAll(io.LimitReader(r.Body, 1<<20))
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "No se pudo leer la solicitud."})
		return
	}
	if !json.Valid(body) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "La solicitud contiene JSON inválido."})
		return
	}
	proxyJSON(w, r, http.MethodPost, "/api/public/turns", body)
}

func proxyJSON(w http.ResponseWriter, r *http.Request, method, path string, body []byte) {
	if apiBase == "" {
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "La API de Turnero no está configurada."})
		return
	}

	req, err := http.NewRequestWithContext(r.Context(), method, apiBase+path, bytes.NewReader(body))
	if err != nil {
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": "No se pudo preparar la solicitud."})
		return
	}
	req.Header.Set("Accept", "application/json")
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}

	resp, err := client.Do(req)
	if err != nil {
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": "No se pudo conectar con el servidor."})
		return
	}
	defer resp.Body.Close()

	responseBody, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": "No se pudo leer la respuesta del servidor."})
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(resp.StatusCode)
	_, _ = w.Write(responseBody)
}

func methodNotAllowed(w http.ResponseWriter) {
	w.Header().Set("Allow", "GET, POST")
	writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "Método no permitido."})
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}
