#!/bin/bash
# Pixiv 全量收藏后台下载上传守护进程

LOG_FILE="/var/log/pixiv-upload.log"
PID_FILE="/tmp/pixiv-daemon.pid"

case "$1" in
  start)
    if [ -f "$PID_FILE" ] && kill -0 $(cat "$PID_FILE") 2>/dev/null; then
      echo "⚠️ 守护进程已在运行 (PID: $(cat $PID_FILE))"
      exit 1
    fi
    
    echo "🌀 启动 Pixiv 守护进程..."
    nohup node /root/.openclaw/workspace/skills/pixiv-pro/daemon-download-upload.js \
      >> "$LOG_FILE" 2>&1 &
    
    echo $! > "$PID_FILE"
    echo "✅ 已启动 (PID: $!)"
    echo "📄 日志: $LOG_FILE"
    echo "📊 进度: /tmp/pixiv-progress.json"
    ;;
    
  stop)
    if [ -f "$PID_FILE" ]; then
      PID=$(cat "$PID_FILE")
      if kill -0 "$PID" 2>/dev/null; then
        echo "🛑 停止守护进程 (PID: $PID)..."
        kill "$PID"
        rm -f "$PID_FILE"
        echo "✅ 已停止"
      else
        echo "⚠️ 进程已不存在"
        rm -f "$PID_FILE"
      fi
    else
      echo "⚠️ 未找到 PID 文件"
    fi
    ;;
    
  status)
    if [ -f "$PID_FILE" ] && kill -0 $(cat "$PID_FILE") 2>/dev/null; then
      echo "✅ 守护进程运行中 (PID: $(cat $PID_FILE))"
      echo ""
      if [ -f "/tmp/pixiv-progress.json" ]; then
        echo "📊 当前进度:"
        cat /tmp/pixiv-progress.json | jq .
      fi
      echo ""
      echo "📄 最近日志:"
      tail -10 "$LOG_FILE"
    else
      echo "⏹️ 守护进程未运行"
      [ -f "/tmp/pixiv-progress.json" ] && cat /tmp/pixiv-progress.json | jq .
    fi
    ;;
    
  log)
    echo "📄 实时日志 (按 Ctrl+C 退出):"
    tail -f "$LOG_FILE"
    ;;
    
  *)
    echo "用法: $0 {start|stop|status|log}"
    echo ""
    echo "  start  - 启动后台下载上传"
    echo "  stop   - 停止后台任务"
    echo "  status - 查看状态和进度"
    echo "  log    - 查看实时日志"
    exit 1
    ;;
esac