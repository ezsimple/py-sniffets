"""백필 실패분(meaning_ko IS NULL) 재시도. 매일 6시 cron용.
할 일 없거나 기한이 지나면 조용히 종료 (cron 해제 깜빡해도 자동 정지).
사용법: python3 retry_words.py [--limit N]
"""
import sys
import re
import time
from datetime import date

import httpx
from dotenv import load_dotenv
from sqlalchemy import text

load_dotenv()
from database import engine  # noqa: E402
from backfill_words import UA, fetch_dict, fetch_ko  # noqa: E402

EXPIRY = date(2026, 12, 12)  # 다음주까지만 재시도


def quota_ok(client):
    try:  # 하루 1회 probe: 할당량 바닥이면 cron 전체 중단 (실시간 번역에 양보)
        r = client.get("https://api.mymemory.translated.net/get",
                       params={"q": "hello", "langpair": "en|ko"}, timeout=15)
        d = r.json()
        return r.status_code == 200 and d.get("responseStatus") == 200
    except Exception:
        return False


def main():
    if date.today() > EXPIRY:
        print("EXPIRED", flush=True)
        return
    limit = int(sys.argv[sys.argv.index("--limit") + 1]) if "--limit" in sys.argv else 0
    fix_def = "--fix-def" in sys.argv  # 순환 정의(def_en에 자기 단어 포함)만 dictionaryapi로 교정 (할당량 무소비)
    with engine.begin() as c:
        rows = c.execute(text(
            'SELECT word, def_en FROM "MinoWord" WHERE level = 1 AND '
            + ("def_en IS NOT NULL" if fix_def else "meaning_ko IS NULL")
            + " ORDER BY word"
            + (f" LIMIT {limit}" if limit else ""))).all()
    if fix_def:
        words = [w for w, d in rows
                 if d and re.search(r"\b" + re.escape(w) + r"\b", d, re.I)]
    else:
        words = [r[0] for r in rows]
    if not words:
        print("EMPTY", flush=True)  # 다 찼으면 할 일 없음
        return
    print(f"todo={len(words)}", flush=True)
    fixed = 0
    with httpx.Client(headers=UA) as client:
        if not fix_def and not quota_ok(client):
            print("QUOTA_EXHAUSTED", flush=True)  # 내일 6시 cron에서 재시도
            return
        for i, w in enumerate(words):
            info = fetch_dict(client, w)
            if fix_def:
                ko = None  # MyMemory 호출 없음
                time.sleep(0.5)  # 사전 API 연속호출 제한 회피
            else:
                time.sleep(1.0)  # MyMemory 눈치용 순차·여유 대기
                ko = fetch_ko(client, w)
                time.sleep(1.0)
            if ko or info.get("phonetic") or info.get("def_en"):
                with engine.begin() as c:  # 새로 받은 값만 덮어쓰기
                    c.execute(text(
                        'UPDATE "MinoWord" SET phonetic = COALESCE(:ph, phonetic),'
                        " audio_url = COALESCE(:au, audio_url), def_en = COALESCE(:de, def_en),"
                        " meaning_ko = COALESCE(:ko, meaning_ko) WHERE word = :w"),
                        {"w": w, "ph": info.get("phonetic"), "au": info.get("audio_url"),
                         "de": info.get("def_en"), "ko": ko})
                fixed += 1
            if (i + 1) % 100 == 0:
                print(f"... {i + 1}/{len(words)} fixed={fixed}", flush=True)
    print(f"DONE fixed={fixed}/{len(words)}", flush=True)


if __name__ == "__main__":
    main()
