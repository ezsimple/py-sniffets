"""단어 백필 1회성 스크립트 (런타임 아님). 재실행 시 미등록 단어만 처리.
사용법: python3 backfill_words.py [--limit N]
"""
import os
import re
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor

import httpx
from dotenv import load_dotenv
from sqlalchemy import text

load_dotenv()
from database import engine  # noqa: E402

# 닫힌 부류 150개: 클릭·밑줄 제외 (level 0, API 호출 없음)
STOPWORDS = set("""a an the this that these those my your his her its our their mine yours hers
ours theirs myself yourself himself herself itself ourselves yourselves themselves
i you he she it we they me him us them who whom whose which what whatever whoever
is am are was were be been being do does did doing done have has had having will
would shall should can could may might must ought need dare used to of in on at
by for with about into over after before between through during under above below
up down out off again further then once here there when where why how all any
both each few more most other some such no nor not only own same so than too
very and but or nor for yet as if because until while whereas though although
unless since than that whether either neither not no yes on off up down in out""".split())

UA = {"User-Agent": "mino-word-backfill/1.0"}
_tls = threading.local()  # 스레드별 httpx.Client (커넥션 풀 경합 방지)


def _client():
    c = getattr(_tls, "client", None)
    if c is None:
        c = _tls.client = httpx.Client(headers=UA)
    return c


def norm_phon(s):  # 폰 화면 깨짐·낯선 기호 정리 (ɹ 뒤집힌r, ͡ 타이바, ̩ 음절점, ɡ 필기체g)
    for a, b in (("ɹ", "r"), ("͡", ""), ("̩", ""), ("ɡ", "g")):
        s = s.replace(a, b)
    return s


def fetch_dict(client, word):
    try:  # dictionaryapi.dev: 발음·오디오·영문정의 1줄
        r = client.get(f"https://api.dictionaryapi.dev/api/v2/entries/en/{word}", timeout=15)
        if r.status_code != 200:
            return {}
        e = r.json()[0]
        phon = norm_phon(e.get("phonetic") or "")
        audio = ""
        for p in e.get("phonetics", []) or []:
            if not phon and p.get("text"):
                phon = norm_phon(p["text"])
            if not audio and p.get("audio"):
                audio = p["audio"]
        def_en = ""
        cands = [d.get("definition") for m in e.get("meanings", []) or []
                 for d in m.get("definitions", []) or [] if d.get("definition")]
        if cands:  # 자기 자신을 설명하는 순환 정의 제외 (tall → Someone ... that is tall)
            pat = re.compile(r"\b" + re.escape(word) + r"\b", re.I)
            def_en = next((c for c in cands if not pat.search(c)), cands[0])[:500]
        return {"phonetic": phon[:128], "audio_url": audio or None, "def_en": def_en or None}
    except Exception:
        return {}


def fetch_ko(client, word):
    try:  # MyMemory: 한글 뜻만
        r = client.get("https://api.mymemory.translated.net/get",
                       params={"q": word, "langpair": "en|ko"}, timeout=15)
        if r.status_code == 429:  # 할당량 초과 시 대기 후 1회 재시도
            time.sleep(10)
            r = client.get("https://api.mymemory.translated.net/get",
                           params={"q": word, "langpair": "en|ko"}, timeout=15)
        if r.status_code != 200:
            return None
        t = (r.json().get("responseData") or {}).get("translatedText", "")
        if t and t.strip().lower() == word.lower():
            return None  # MyMemory가 모르면 영어 그대로 돌려줌 → 오역 대신 빈값
        return t or None
    except Exception:
        return None


def one(word):
    if word in STOPWORDS:  # 제외어는 API 호출 없이 저장
        level, info, ko = 0, {}, None
    else:
        level = 1  # v1은 내용어 전부 1, v2에서 NGSL로 1/2 정교화
        client = _client()
        info = fetch_dict(client, word)
        ko = fetch_ko(client, word)
    try:
        with engine.begin() as c:
            c.execute(text(
                'INSERT INTO "MinoWord"(word, level, phonetic, audio_url, def_en, meaning_ko)'
                " VALUES (:w, :lv, :ph, :au, :de, :ko) ON CONFLICT (word) DO NOTHING"),
                {"w": word, "lv": level, "ph": info.get("phonetic"),
                 "au": info.get("audio_url"), "de": info.get("def_en"), "ko": ko})
    except Exception as e:
        print(f"FAIL {word}: {e}", flush=True)


def main():
    limit = int(sys.argv[sys.argv.index("--limit") + 1]) if "--limit" in sys.argv else 0
    with engine.begin() as c:
        rows = [r[0] for r in c.execute(text('SELECT q FROM "MinoQuotes"'))]
        have = {r[0] for r in c.execute(text('SELECT word FROM "MinoWord"'))}
    words = sorted({w.lower() for q in rows for w in re.findall(r"[A-Za-z]+", q or "")} - have)
    if limit:
        words = words[:limit]
    print(f"quotes={len(rows)} todo={len(words)}", flush=True)

    done = 0
    with ThreadPoolExecutor(max_workers=8) as ex:  # 순차 1.5초/건 → 8병렬로 단축
        for _ in ex.map(one, words):
            done += 1
            if done % 200 == 0:
                print(f"... {done}/{len(words)}", flush=True)
    print("DONE", flush=True)


if __name__ == "__main__":
    main()
