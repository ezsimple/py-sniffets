#!/bin/bash

export FLASK_APP=app
export FLASK_DEBUG=False
export APPLICATION_MODE=PRODUCTION

PATH=.:$PATH:/home/ubuntu/.pyenv/shims

[[ -f master.pid ]] && kill -9 `cat master.pid`
rm -f /tmp/toy-project.sock
# ini 절대경로 사용(상대경로면 reload 시 realpath 실패로 워커 전멸→502)
# touch-reload는 ini 안의 uwsgi.reload 파일로만 감시. 디렉토리 감시 금지(git checkout만으로 reload 유발)
nohup uwsgi --ini /home/ubuntu/py-sniffets/toy-project/uwsgi-toy-project.ini &
