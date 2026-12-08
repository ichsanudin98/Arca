#!/bin/sh
# arca.sh — Menu interaktif & CLI pengelola proyek Arca (Astro + Arca Studio)

set -u

ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
RUNTIME_DIR="$ROOT_DIR/.astro"
PID_FILE="$RUNTIME_DIR/arca-server.pid"
MODE_FILE="$RUNTIME_DIR/arca-server.mode"
LOG_FILE="$RUNTIME_DIR/arca-server.log"
DEFAULT_PORT="${ARCA_PORT:-4321}"
export ASTRO_TELEMETRY_DISABLED="${ASTRO_TELEMETRY_DISABLED:-1}"

# Warna ANSI (aktif hanya di terminal interaktif)
if [ -t 1 ]; then
  C_RESET=$(printf '\033[0m')
  C_BOLD=$(printf '\033[1m')
  C_DIM=$(printf '\033[2m')
  C_RED=$(printf '\033[31m')
  C_GREEN=$(printf '\033[32m')
  C_YELLOW=$(printf '\033[33m')
  C_BLUE=$(printf '\033[34m')
  C_CYAN=$(printf '\033[36m')
else
  C_RESET=""
  C_BOLD=""
  C_DIM=""
  C_RED=""
  C_GREEN=""
  C_YELLOW=""
  C_BLUE=""
  C_CYAN=""
fi

info()  { printf '%s[INFO]%s %s\n' "$C_CYAN" "$C_RESET" "$1"; }
ok()    { printf '%s[OK]%s %s\n' "$C_GREEN" "$C_RESET" "$1"; }
warn()  { printf '%s[WARN]%s %s\n' "$C_YELLOW" "$C_RESET" "$1"; }
err()   { printf '%s[ERROR]%s %s\n' "$C_RED" "$C_RESET" "$1" >&2; }

ensure_runtime_dir() {
  if [ ! -d "$RUNTIME_DIR" ]; then
    mkdir -p "$RUNTIME_DIR"
  fi
}

check_prereqs() {
  if ! command -v node >/dev/null 2>&1; then
    err "Node.js tidak ditemukan. Pasang Node.js 18+ terlebih dahulu."
    return 1
  fi
  if ! command -v npm >/dev/null 2>&1; then
    err "npm tidak ditemukan. Pasang npm terlebih dahulu."
    return 1
  fi
  return 0
}

ensure_dependencies() {
  check_prereqs || return 1
  if [ ! -d "$ROOT_DIR/node_modules" ] || [ ! -x "$ROOT_DIR/node_modules/.bin/astro" ]; then
    warn "Dependensi belum terpasang (node_modules tidak lengkap)."
    printf 'Jalankan "npm install" sekarang? [Y/n]: '
    read -r ans
    case "$ans" in
      [nN]|[nN][oO])
        err "Dibatalkan. Jalankan npm install terlebih dahulu."
        return 1
        ;;
      *)
        (cd "$ROOT_DIR" && npm install) || return 1
        ;;
    esac
  fi
  return 0
}

is_pid_running() {
  pid="$1"
  [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null
}

read_pid_file() {
  if [ -f "$PID_FILE" ]; then
    tr -d '[:space:]' < "$PID_FILE"
  fi
}

read_mode_file() {
  if [ -f "$MODE_FILE" ]; then
    tr -d '[:space:]' < "$MODE_FILE"
  else
    printf 'dev'
  fi
}

find_port_pids() {
  port="$1"
  if command -v lsof >/dev/null 2>&1; then
    lsof -ti "tcp:$port" -sTCP:LISTEN 2>/dev/null
  elif command -v fuser >/dev/null 2>&1; then
    fuser "$port/tcp" 2>/dev/null | tr ' ' '\n' | grep -E '^[0-9]+$' || true
  elif command -v ss >/dev/null 2>&1; then
    ss -tlnp "sport = :$port" 2>/dev/null | sed -n 's/.*pid=\([0-9][0-9]*\).*/\1/p' | sort -u
  fi
}

cleanup_pid_files() {
  rm -f "$PID_FILE" "$MODE_FILE"
}

get_server_status() {
  # Output: "running:<pid>:<mode>:<source>" atau "stopped"
  saved_pid=$(read_pid_file)
  saved_mode=$(read_mode_file)

  if is_pid_running "$saved_pid"; then
    printf 'running:%s:%s:pidfile\n' "$saved_pid" "$saved_mode"
    return 0
  fi

  # Bersihkan PID file basi jika prosesnya sudah mati
  if [ -f "$PID_FILE" ]; then
    cleanup_pid_files
  fi

  port_pids=$(find_port_pids "$DEFAULT_PORT" | head -n 1)
  if [ -n "$port_pids" ]; then
    printf 'running:%s:external:port\n' "$port_pids"
    return 0
  fi

  printf 'stopped\n'
  return 1
}

count_projects() {
  if command -v node >/dev/null 2>&1 && [ -f "$ROOT_DIR/src/data/projects.json" ]; then
    node -e "
      const fs = require('fs');
      try {
        const data = JSON.parse(fs.readFileSync('$ROOT_DIR/src/data/projects.json', 'utf8'));
        const list = Array.isArray(data) ? data : (Array.isArray(data.projects) ? data.projects : []);
        console.log(list.length);
      } catch { console.log('?'); }
    " 2>/dev/null
  else
    printf '?'
  fi
}

get_local_ip() {
  if command -v hostname >/dev/null 2>&1; then
    hostname -I 2>/dev/null | awk '{print $1}'
  fi
}

start_server_bg() {
  mode="$1"       # dev | dev-host | preview
  ensure_dependencies || return 1
  ensure_runtime_dir

  status=$(get_server_status || true)
  case "$status" in
    running:*)
      cur_pid=$(printf '%s' "$status" | cut -d: -f2)
      cur_mode=$(printf '%s' "$status" | cut -d: -f3)
      warn "Server sudah berjalan (PID: $cur_pid, mode: $cur_mode, port: $DEFAULT_PORT)."
      return 1
      ;;
  esac

  if [ "$mode" = "preview" ] && [ ! -d "$ROOT_DIR/dist" ]; then
    warn "Folder dist/ belum ada. Menjalankan build terlebih dahulu..."
    (cd "$ROOT_DIR" && npm run build) || return 1
  fi

  astro_bin="$ROOT_DIR/node_modules/.bin/astro"
  : > "$LOG_FILE"

  info "Menjalankan Arca ($mode) di background pada port $DEFAULT_PORT..."

  case "$mode" in
    dev)
      (cd "$ROOT_DIR" && nohup "$astro_bin" dev --port "$DEFAULT_PORT" >>"$LOG_FILE" 2>&1 </dev/null & printf '%s' "$!" > "$PID_FILE")
      ;;
    dev-host)
      (cd "$ROOT_DIR" && nohup "$astro_bin" dev --host --port "$DEFAULT_PORT" >>"$LOG_FILE" 2>&1 </dev/null & printf '%s' "$!" > "$PID_FILE")
      ;;
    preview)
      (cd "$ROOT_DIR" && nohup "$astro_bin" preview --port "$DEFAULT_PORT" >>"$LOG_FILE" 2>&1 </dev/null & printf '%s' "$!" > "$PID_FILE")
      ;;
    *)
      err "Mode server tidak dikenal: $mode"
      return 1
      ;;
  esac

  printf '%s' "$mode" > "$MODE_FILE"
  new_pid=$(read_pid_file)

  # Tunggu sebentar untuk memastikan proses tidak langsung crash
  sleep 2
  if is_pid_running "$new_pid"; then
    ok "Server aktif! (PID: $new_pid)"
    printf '  %sGaleri :%s http://localhost:%s\n' "$C_BOLD" "$C_RESET" "$DEFAULT_PORT"
    if [ "$mode" != "preview" ]; then
      printf '  %sStudio :%s http://localhost:%s/studio\n' "$C_BOLD" "$C_RESET" "$DEFAULT_PORT"
    fi
    if [ "$mode" = "dev-host" ]; then
      lan_ip=$(get_local_ip)
      if [ -n "$lan_ip" ]; then
        printf '  %sLAN    :%s http://%s:%s\n' "$C_BOLD" "$C_RESET" "$lan_ip" "$DEFAULT_PORT"
      fi
    fi
    printf '  %sLog    :%s %s\n' "$C_BOLD" "$C_RESET" "$LOG_FILE"
    return 0
  else
    err "Server gagal bertahan saat startup. Cuplikan log:"
    tail -n 20 "$LOG_FILE" 2>/dev/null || true
    cleanup_pid_files
    return 1
  fi
}

start_server_fg() {
  ensure_dependencies || return 1
  status=$(get_server_status || true)
  case "$status" in
    running:*)
      cur_pid=$(printf '%s' "$status" | cut -d: -f2)
      warn "Server sudah berjalan di background (PID: $cur_pid) pada port $DEFAULT_PORT."
      warn "Hentikan dulu sebelum menjalankan mode foreground."
      return 1
      ;;
  esac

  info "Menjalankan dev server secara interaktif (tekan Ctrl+C untuk berhenti)..."
  trap 'true' INT
  (cd "$ROOT_DIR" && "$ROOT_DIR/node_modules/.bin/astro" dev --port "$DEFAULT_PORT") || true
  trap - INT
}

kill_pid_gracefully() {
  target_pid="$1"
  if ! is_pid_running "$target_pid"; then
    return 0
  fi

  # Kirim SIGTERM ke anak proses terlebih dahulu jika pgrep tersedia
  if command -v pgrep >/dev/null 2>&1; then
    children=$(pgrep -P "$target_pid" 2>/dev/null || true)
    for cpid in $children; do
      kill -TERM "$cpid" 2>/dev/null || true
    done
  fi

  kill -TERM "$target_pid" 2>/dev/null || true

  waited=0
  while is_pid_running "$target_pid" && [ "$waited" -lt 5 ]; do
    sleep 1
    waited=$((waited + 1))
  done

  if is_pid_running "$target_pid"; then
    warn "Proses $target_pid belum berhenti, mengirim SIGKILL..."
    kill -KILL "$target_pid" 2>/dev/null || true
  fi
}

stop_server() {
  saved_pid=$(read_pid_file)
  stopped_any=0

  if is_pid_running "$saved_pid"; then
    info "Menghentikan server Arca (PID: $saved_pid)..."
    kill_pid_gracefully "$saved_pid"
    stopped_any=1
  fi
  cleanup_pid_files

  # Cek apakah masih ada proses lain yang mendengarkan port default
  port_pids=$(find_port_pids "$DEFAULT_PORT")
  if [ -n "$port_pids" ]; then
    for ppid in $port_pids; do
      info "Menghentikan proses pada port $DEFAULT_PORT (PID: $ppid)..."
      kill_pid_gracefully "$ppid"
      stopped_any=1
    done
  fi

  if [ "$stopped_any" -eq 1 ]; then
    ok "Server Arca berhasil dihentikan."
  else
    warn "Tidak ada server Arca yang sedang berjalan."
  fi
}

restart_server() {
  mode=$(read_mode_file)
  if [ "$mode" != "dev" ] && [ "$mode" != "dev-host" ] && [ "$mode" != "preview" ]; then
    mode="dev"
  fi
  info "Me-restart server Arca (mode: $mode)..."
  stop_server
  sleep 1
  start_server_bg "$mode"
}

show_logs() {
  if [ ! -f "$LOG_FILE" ]; then
    warn "Belum ada file log di $LOG_FILE."
    return 0
  fi

  printf '\n%s--- 30 Baris Terakhir Log ---%s\n' "$C_BOLD" "$C_RESET"
  tail -n 30 "$LOG_FILE"
  printf '%s-----------------------------%s\n' "$C_BOLD" "$C_RESET"
  printf 'Ikuti log secara live (tail -f)? [y/N]: '
  read -r ans
  case "$ans" in
    [yY]|[yY][eE][sS])
      info "Menampilkan live log (tekan Ctrl+C untuk kembali ke menu)..."
      # Tangkap SIGINT di parent agar Ctrl+C menghentikan tail -f dan kembali ke menu
      trap 'true' INT
      tail -f "$LOG_FILE" || true
      trap - INT
      ;;
  esac
}

run_build() {
  ensure_dependencies || return 1
  printf 'Masukkan SITE_URL opsional (Enter untuk lewati/default): '
  read -r site_url
  info "Menjalankan sanitasi & production build..."
  if [ -n "$site_url" ]; then
    (cd "$ROOT_DIR" && SITE_URL="$site_url" npm run build)
  else
    (cd "$ROOT_DIR" && npm run build)
  fi
  rc=$?
  if [ "$rc" -eq 0 ]; then
    ok "Build selesai! Output statis tersedia di $ROOT_DIR/dist"
  else
    err "Build gagal (exit code: $rc)."
  fi
  return "$rc"
}

run_add_project() {
  ensure_dependencies || return 1
  info "Membuka CLI tambah karya (npm run add)..."
  (cd "$ROOT_DIR" && npm run add)
}

run_sanitize() {
  ensure_dependencies || return 1
  info "Menjalankan sanitasi HTML di public/apps/ (npm run sanitize)..."
  (cd "$ROOT_DIR" && npm run sanitize) && ok "Sanitasi selesai."
}

run_npm_install() {
  check_prereqs || return 1
  info "Menjalankan npm install..."
  (cd "$ROOT_DIR" && npm install) && ok "Dependensi berhasil dipasang/diperbarui."
}

open_in_browser() {
  printf 'Buka halaman:\n'
  printf '  1) Galeri Utama (http://localhost:%s)\n' "$DEFAULT_PORT"
  printf '  2) Arca Studio  (http://localhost:%s/studio)\n' "$DEFAULT_PORT"
  printf 'Pilihan [1/2]: '
  read -r target
  case "$target" in
    2) url="http://localhost:$DEFAULT_PORT/studio" ;;
    *) url="http://localhost:$DEFAULT_PORT" ;;
  esac

  if command -v xdg-open >/dev/null 2>&1; then
    xdg-open "$url" >/dev/null 2>&1 &
    ok "Membuka $url di browser..."
  elif command -v open >/dev/null 2>&1; then
    open "$url" >/dev/null 2>&1 &
    ok "Membuka $url di browser..."
  else
    warn "Utilitas pembuka browser (xdg-open/open) tidak ditemukan."
    printf 'Silakan buka manual: %s\n' "$url"
  fi
}

clean_artifacts() {
  status=$(get_server_status || true)
  case "$status" in
    running:*)
      warn "Server sedang berjalan. Hentikan server terlebih dahulu sebelum membersihkan cache."
      return 1
      ;;
  esac

  printf 'Bersihkan folder dist/, cache .astro/, dan file log? [y/N]: '
  read -r ans
  case "$ans" in
    [yY]|[yY][eE][sS])
      rm -rf "$ROOT_DIR/dist" "$RUNTIME_DIR"
      ok "Cache .astro/, dist/, dan log berhasil dibersihkan."
      ;;
    *)
      info "Pembersihan dibatalkan."
      ;;
  esac
}

show_status_detail() {
  status=$(get_server_status || true)
  project_count=$(count_projects)
  node_ver=$(node -v 2>/dev/null || printf 'tidak ada')

  printf '\n%s=== Status Proyek Arca ===%s\n' "$C_BOLD" "$C_RESET"
  printf 'Direktori    : %s\n' "$ROOT_DIR"
  printf 'Node.js      : %s\n' "$node_ver"
  printf 'Total Karya  : %s\n' "$project_count"
  printf 'Port Default : %s\n' "$DEFAULT_PORT"

  case "$status" in
    running:*)
      cur_pid=$(printf '%s' "$status" | cut -d: -f2)
      cur_mode=$(printf '%s' "$status" | cut -d: -f3)
      cur_src=$(printf '%s' "$status" | cut -d: -f4)
      printf 'Server       : %sAKTIF%s (PID: %s, Mode: %s, Sumber: %s)\n' \
        "$C_GREEN" "$C_RESET" "$cur_pid" "$cur_mode" "$cur_src"
      printf 'URL Galeri   : http://localhost:%s\n' "$DEFAULT_PORT"
      printf 'URL Studio   : http://localhost:%s/studio\n' "$DEFAULT_PORT"
      ;;
    *)
      printf 'Server       : %sBERHENTI%s\n' "$C_RED" "$C_RESET"
      ;;
  esac

  if [ -d "$ROOT_DIR/dist" ]; then
    printf 'Build (dist/): %sTersedia%s\n' "$C_GREEN" "$C_RESET"
  else
    printf 'Build (dist/): %sBelum ada%s\n' "$C_YELLOW" "$C_RESET"
  fi
  printf '%s==========================%s\n' "$C_BOLD" "$C_RESET"
}

pause_prompt() {
  printf '\nTekan [Enter] untuk kembali ke menu...'
  read -r _dummy
}

print_banner() {
  if [ -t 1 ]; then
    clear 2>/dev/null || true
  fi

  status=$(get_server_status || true)
  project_count=$(count_projects)

  case "$status" in
    running:*)
      cur_pid=$(printf '%s' "$status" | cut -d: -f2)
      cur_mode=$(printf '%s' "$status" | cut -d: -f3)
      status_badge="${C_GREEN}● RUNNING${C_RESET} (PID ${cur_pid} | mode: ${cur_mode} | :${DEFAULT_PORT})"
      ;;
    *)
      status_badge="${C_RED}○ STOPPED${C_RESET}"
      ;;
  esac

  printf '%s=====================================================%s\n' "$C_BLUE" "$C_RESET"
  printf '%s  ARCA — Menu Pengelola Proyek%s\n' "$C_BOLD" "$C_RESET"
  printf '%s=====================================================%s\n' "$C_BLUE" "$C_RESET"
  printf '  Status Server : %s\n' "$status_badge"
  printf '  Total Karya   : %s proyek\n' "$project_count"
  printf '  Lokasi        : %s%s%s\n' "$C_DIM" "$ROOT_DIR" "$C_RESET"
  printf '%s-----------------------------------------------------%s\n' "$C_BLUE" "$C_RESET"
  printf '  %s1)%s Start Dev Server (Background)\n' "$C_BOLD" "$C_RESET"
  printf '  %s2)%s Start Dev Server (Foreground / Live Terminal)\n' "$C_BOLD" "$C_RESET"
  printf '  %s3)%s Start Dev Server (Expose LAN / --host)\n' "$C_BOLD" "$C_RESET"
  printf '  %s4)%s Stop Server\n' "$C_BOLD" "$C_RESET"
  printf '  %s5)%s Restart Server\n' "$C_BOLD" "$C_RESET"
  printf '  %s6)%s Status Detail & Log Server\n' "$C_BOLD" "$C_RESET"
  printf '  %s---------------------------------------------------%s\n' "$C_DIM" "$C_RESET"
  printf '  %s7)%s Build Produksi (npm run build)\n' "$C_BOLD" "$C_RESET"
  printf '  %s8)%s Start Preview Server (Hasil Build dist/)\n' "$C_BOLD" "$C_RESET"
  printf '  %s9)%s Tambah Karya via CLI (npm run add)\n' "$C_BOLD" "$C_RESET"
  printf ' %s10)%s Sanitasi HTML (npm run sanitize)\n' "$C_BOLD" "$C_RESET"
  printf ' %s11)%s Install / Update Dependensi (npm install)\n' "$C_BOLD" "$C_RESET"
  printf ' %s12)%s Buka di Browser (Galeri / Studio)\n' "$C_BOLD" "$C_RESET"
  printf ' %s13)%s Bersihkan Cache & Build (dist/ & .astro/)\n' "$C_BOLD" "$C_RESET"
  printf '  %s0)%s Keluar\n' "$C_BOLD" "$C_RESET"
  printf '%s=====================================================%s\n' "$C_BLUE" "$C_RESET"
}

interactive_menu() {
  while true; do
    print_banner
    printf 'Pilih menu [0-13]: '
    if ! read -r choice; then
      printf '\n'
      break
    fi

    case "$choice" in
      1)  start_server_bg "dev"; pause_prompt ;;
      2)  start_server_fg; pause_prompt ;;
      3)  start_server_bg "dev-host"; pause_prompt ;;
      4)  stop_server; pause_prompt ;;
      5)  restart_server; pause_prompt ;;
      6)  show_status_detail; show_logs; pause_prompt ;;
      7)  run_build; pause_prompt ;;
      8)  start_server_bg "preview"; pause_prompt ;;
      9)  run_add_project; pause_prompt ;;
      10) run_sanitize; pause_prompt ;;
      11) run_npm_install; pause_prompt ;;
      12) open_in_browser; pause_prompt ;;
      13) clean_artifacts; pause_prompt ;;
      0|q|Q|exit)
        info "Sampai jumpa!"
        break
        ;;
      *)
        warn "Pilihan tidak valid: '$choice'"
        sleep 1
        ;;
    esac
  done
}

print_usage() {
  cat <<EOF
Penggunaan: $(basename "$0") [perintah]

Tanpa argumen: membuka menu interaktif.

Perintah cepat:
  start       Jalankan dev server di background (port $DEFAULT_PORT)
  start-host  Jalankan dev server dengan --host di background
  dev         Jalankan dev server di foreground
  preview     Jalankan preview server (dist/) di background
  stop        Hentikan server yang sedang berjalan
  restart     Restart server background
  status      Tampilkan status server & proyek
  logs        Tampilkan log server
  build       Jalankan production build
  add         Tambah karya via CLI
  sanitize    Sanitasi ulang file HTML di public/apps/
  clean       Bersihkan dist/ dan cache .astro/
  help        Tampilkan bantuan ini
EOF
}

# Dukungan argumen CLI langsung atau masuk ke menu interaktif
case "${1:-}" in
  "")           interactive_menu ;;
  start)        start_server_bg "dev" ;;
  start-host)   start_server_bg "dev-host" ;;
  dev)          start_server_fg ;;
  preview)      start_server_bg "preview" ;;
  stop)         stop_server ;;
  restart)      restart_server ;;
  status)       show_status_detail ;;
  logs)         show_logs ;;
  build)        run_build ;;
  add)          run_add_project ;;
  sanitize)     run_sanitize ;;
  clean)        clean_artifacts ;;
  help|-h|--help) print_usage ;;
  *)
    err "Perintah tidak dikenal: $1"
    print_usage
    exit 1
    ;;
esac
