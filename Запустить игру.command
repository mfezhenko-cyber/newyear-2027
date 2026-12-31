#!/bin/bash
# Двойной клик — запустить игру. Mac не уснёт, пока окно открыто.
cd "$(dirname "$0")"
if command -v caffeinate >/dev/null 2>&1; then
  caffeinate -dimsu python3 server.py "$@"
else
  python3 server.py "$@"
fi
echo
read -n 1 -s -r -p "Игра остановлена. Нажмите любую клавишу, чтобы закрыть окно…"
