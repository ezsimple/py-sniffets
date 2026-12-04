from sqlalchemy import Column, Text, Integer, SmallInteger, DateTime, func, Sequence, Index, UniqueConstraint, String, ForeignKey, cast
from sqlalchemy.ext.declarative import declarative_base

Base = declarative_base()

class MinoQuote(Base):
    __tablename__ = 'MinoQuotes'
    
    id = Column(Integer, Sequence('minoquote_id_seq'), primary_key=True, nullable=False)  # 자동 번호 생성 및 유일성 보장
    q = Column(Text, nullable=False)  # 명언, 복합 키의 일부
    a = Column(Text, nullable=False)  # 저자, 복합 키의 일부
    t = Column(Text)  # 주제
    reg_date = Column(DateTime, server_default=func.now())  # 저장일시
    like_count = Column(Integer, default=0)  # 좋아요 수를 저장하는 필드

    '''
    복합 기본 키 및 유일 제약 조건 설정
    UniqueConstraint를 import하여 복합 유일 제약 조건을 설정할 수 있도록 하였습니다.
    이제 이 코드로 MinoQuote 클래스를 정의하면 q와 a의 조합이 유일하게 유지됩니다. 
    '''
    __table_args__ = (
        Index('idx_minoquote_id', 'id'),  # 인덱스 생성
        UniqueConstraint('q', 'a', name='uq_minoquote_q_a')  # q, a에 유일 제약 조건 추가
    )

'''
Text(length=255): q와 a의 길이를 255자로 제한하여 인덱스 크기를 줄였습니다. 필요에 따라 이 값을 조정할 수 있습니다.
해시 인덱스: func.md5(q + a)를 사용하여 q와 a의 조합에 대한 해시 인덱스를 생성했습니다. 이렇게 하면 긴 문자열 대신 해시 값을 인덱싱하여 인덱스 크기를 줄일 수 있습니다.
이 구조로 테이블을 설계하면, id를 기반으로 효율적으로 조회할 수 있으며, q와 a의 조합에 대한 유일성도 보장됩니다. 인덱스 크기 문제를 피하면서 성능을 최적화할 수 있습니다.

like_count는 MinoQuote2 테이블에 두어 명언에 대한 총 좋아요 수를 효율적으로 관리합니다.
'''
class MinoQuote2(Base):
    __tablename__ = 'MinoQuotes2'
    
    id = Column(Integer, Sequence('minoquote2_id_seq'), primary_key=True, nullable=False)  # 자동 번호 생성 및 유일성 보장
    q = Column(String(length=1024), nullable=False)  # 명언
    a = Column(String(length=32), nullable=False)   # 저자, 길이를 제한
    t = Column(String(length=16))  
    reg_date = Column(DateTime, server_default=func.now())  # 저장일시
    like_count = Column(Integer, default=0)  # 좋아요 수를 저장하는 필드

    __table_args__ = (
        UniqueConstraint('q', 'a', name='uq_minoquote2_q_a'),  # q, a에 유일 제약 조건 추가
        Index('idx_minoquote2_hash', func.md5(q + a))  # q와 a의 해시를 사용한 인덱스
    )

'''
MinoLike 테이블은 사용자와 명언 간의 관계를 저장하는 데 집중하며, 좋아요 수 자체는 필요하지 않습니다.
'''
class MinoLike(Base):
    __tablename__ = 'MinoLikes'
    
    id = Column(Integer, primary_key=True, nullable=False)  # 자동 번호 생성
    user_id = Column(String(length=256), nullable=False)  # 사용자 ID
    quote_id = Column(Integer, ForeignKey('MinoQuotes.id'), nullable=False)  # MinoQuote2의 외래 키
    created_at = Column(DateTime, server_default=func.now())  # 생성일시

    __table_args__ = (
        UniqueConstraint('user_id', 'quote_id', name='uq_mino_like_user_quote'),  # 동일한 user_id와 quote_id 조합에 대해 유일 제약 조건 추가
        Index('idx_mino_like_hash', func.md5(user_id + cast(quote_id, String))),  # user_id와 quote_id의 해시를 사용한 인덱스
        Index('idx_mino_like_created_at', 'created_at')  # created_at 인덱스 추가
    )

'''
영문 격언 번역 캐시: 외부 번역 API 호출을 줄이기 위한 용도.
원문 전체를 키로 쓰면 인덱스가 커지므로 md5 해시를 PK로 사용 (기존 코드의 해시 인덱스 관행과 동일).
'''
class MinoTransCache(Base):
    __tablename__ = 'MinoTransCache'

    q_hash = Column(String(length=32), primary_key=True, nullable=False)  # md5(원문)
    q = Column(Text, nullable=False)  # 영문 원문
    q_ko = Column(Text, nullable=False)  # 한글 번역
    reg_date = Column(DateTime, server_default=func.now())  # 저장일시


'''
단어 사전: 런타임 외부 호출 대신 DB 고정 (MinoTransCache 패턴의 단어 레벨 확장).
조회 키=단어 자체, 별도 매핑 테이블 없음.
'''
class MinoWord(Base):
    __tablename__ = 'MinoWord'

    word = Column(String(length=64), primary_key=True, nullable=False)  # 소문자 정규화
    level = Column(SmallInteger, nullable=False, server_default='0')  # 0=제외, 1=기본, 2=심화
    phonetic = Column(String(length=128))  # 발음기호
    audio_url = Column(Text)  # 파일이 아닌 URL만
    def_en = Column(Text)  # 영문 정의 1줄
    meaning_ko = Column(Text)  # 한글 뜻
    reg_date = Column(DateTime, server_default=func.now())
