"""역대 선수(위키백과) → 게임 데이터 변환에 쓰는 함수들. build_data.py 에서 사용"""
import re
import unicodedata

import numpy as np

POS = ["GK", "CB", "LB", "RB", "DM", "CM", "AM", "LM", "RM", "LW", "RW", "ST"]


def m(*ps):
    return sum(1 << POS.index(p) for p in ps)


# 위키백과 포지션 표기 → 게임 포지션 (앞에 있는 규칙부터, 처음 맞는 것 하나)
RULES = [
    (r"goal ?keep|^gk$", m("GK")),
    (r"left[- ]?(wing[- ]?)?back|left full[- ]?back", m("LB")),
    (r"right[- ]?(wing[- ]?)?back|right full[- ]?back", m("RB")),
    (r"cent(re|er|ral)[- ]?(half|back|defen)|sweeper|stopper|libero", m("CB")),
    (r"full[- ]?back|wing[- ]?back", m("LB", "RB")),
    (r"defensive mid|holding mid|anchor", m("DM")),
    (r"attacking mid|playmaker|number 10", m("AM")),
    (r"left[- ](sided )?mid", m("LM")),
    (r"right[- ](sided )?mid", m("RM")),
    (r"(outside|wide)[- ]?left|left[- ]?wing|left[- ]?outside", m("LM", "LW")),
    (r"(outside|wide)[- ]?right|right[- ]?wing|right[- ]?outside", m("RM", "RW")),
    (r"wing[- ]?half|half[- ]?back|left half|right half", m("DM", "CM")),
    (r"inside|second striker|support striker", m("AM", "ST")),
    (r"wing(er|$)|outside forward|wide mid", m("LW", "RW")),
    (r"centr(al|e) mid|box-to-box", m("CM")),
    (r"midfield", m("DM", "CM", "AM")),
    (r"forward|striker|attack", m("ST")),
    (r"defen|back$", m("CB", "LB", "RB")),
]


def pos_mask(text):
    """앞에 적힌 포지션부터 최대 3개까지"""
    out = 0
    text = re.sub(r"\(.*?\)|\{\{.*?\}\}", lambda x: " , " if x.group().startswith("{{") and "|" not in x.group() else " " + x.group().replace("|", ","), text)
    for part in re.split(r"[,/;]|<br ?/?>|\band\b|\bor\b|\n|•", text):
        part = part.strip(" .{}()'")
        for pat, mask in RULES:
            if re.search(pat, part):
                if bin(out | mask).count("1") <= 3:
                    out |= mask
                break
    return out


def norm(name):
    s = unicodedata.normalize("NFKD", name)
    return re.sub(r"[^a-z]", "", "".join(c for c in s if not unicodedata.combining(c)).lower())


YOUTH = re.compile(r"u-?\s?\d\d|under[- ]?\d\d|olympic|\bb\b|youth|amateur|reserve|futsal|beach|wartime|league xi|xi$", re.I)


def senior(nat):
    """정보 상자의 대표팀 줄 중 A대표만 [[팀, 출전(None=모름), 골]]"""
    return [x for x in nat if x[0] and not YOUTH.search(x[0])]


def fit(X, y):
    """선형 회귀 + 예측 분산이 줄어드는 만큼 되살림 → predict(x)"""
    X, y = np.asarray(X, float), np.asarray(y, float)
    A = np.c_[np.ones(len(X)), X]
    with np.errstate(all="ignore"):
        ata, aty = A.T @ A, A.T @ y
    w = np.linalg.lstsq(ata + np.eye(A.shape[1]) * 1e-3, aty, rcond=None)[0]
    with np.errstate(all="ignore"):  # 맥 기본 numpy 의 잘못된 경고 숨김
        p = A @ w
    k = y.std() / max(p.std(), 1e-6)
    k = min(k, 1.5)
    print(f"OVR estimate: n={len(y)} corr={np.corrcoef(p, y)[0, 1]:.2f}")
    return lambda x: float(y.mean() + (w @ np.r_[1.0, x] - y.mean()) * k)


def spell_end(s, e, born):
    if e is not None:
        return e
    if s < 2008:  # 오래된 문서에서 끝 연도가 빠진 경우
        return min(s + 6, (born + 38) if born else s + 6) if s < 2000 else s + 6
    return 2026


def seasons_of(s, e):
    """연도 구간 → 시즌(시작 연도) 구간. 1998–2003 → 98/99 ~ 02/03"""
    return s, max(s, e - 1)
