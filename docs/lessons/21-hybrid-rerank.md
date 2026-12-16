# 21강 — 섞어 찾고 다시 줄 세우기

2026-12-16. `id: hybrid-rerank`, 04 검색과 지식의 세 번째 레슨, **만드는 사람 길의 세 번째 레슨**, 10단계. 일반 규칙은 `docs/design.md`, 글은 `docs/writing.md`(7.20절이 만드는 사람 레슨의 낱말, 7.22절이 지난 레슨, 이 레슨에서 정할 것은 새 7.23절 — 7절에 초안), 엔진은 `docs/builder-engine.md`(2절의 이 레슨 스케치, N3 순위 막대, 8.2 맞춤 예산, 10절 1b 결정). 이 문서가 그들과 어긋나면 이 레슨에 한해 이 문서가 맞다. 20강 설계(`docs/lessons/20-vector-search.md`)의 저장소 · 평가 세트 · 머리글 · 지시 · 시간 견본 · 모델 자리를 이어 쓰고, 이 문서는 그와 다른 것만 적는다.

**구현했다(2026-12-16).** 글의 정본은 `src/course/lessons/hybrid-rerank.ts`, 후보 · 키워드 무게 · 합치기 · 재순위 점수 · 찾은 비율 · 시간 · 토큰의 정본은 `src/course/lib/hybrid.ts`다(테스트 먼저, 10절). 2차 검토와 구현에서 바꾼 것은 **13절**에 모았다 — 아래 3 ~ 6절의 표가 13절과 어긋나면 13절이 맞다(3 · 5절의 큰 표는 고쳐 두었다). 이 문서 안의 "N강"은 문서용 이름이고, 화면에는 서수("열네 번째 레슨", "지난 레슨")만 쓴다. 12절의 열린 질문은 2차 검토에서 모두 권고대로 정했다. 아래 수는 모두 시제품 스크립트(20강 `vectors.ts`를 그대로 불러 셈)로 맞췄다.

## 1. 푸는 질문

"뜻으로만 찾으면 왜 상품 번호를 놓치나." (조사 문서의 "주문 번호"는 20강 9단계가 정한 상품 번호 30412로 잇는다.)

20강 9단계는 번호 질문 "상품 번호 30412 발볼 넓어요?"에서 벡터 검색이 패딩 슬립온(D)을 놓친 채(5위 · 1.7) 끝났고, 콜아웃이 이 레슨을 가리켰다. 이 레슨은 그 실패를 푼다.

이 레슨이 보이는 것:

1. 번호 질문은 벡터 검색만으로는 찾지 못한다 — 20강 9단계 그대로(1단계).
2. 키워드 검색은 질문의 낱말이 글자 그대로 든 청크를 찾는다. 30412는 패딩 슬립온 청크에만 있어 1위로 찾는다(2단계).
3. 키워드 검색은 뜻을 보지 않아, 겨울 신발 질문에서는 "겨울" · "신발"이 많이 나오는 공지 · 다른 신발을 앞에 세우고 필요한 청크를 놓친다 — 두 검색은 서로 다른 것을 놓친다(3단계).
4. 두 검색기를 동시에 돌리면 검색 시간은 긴 쪽(250밀리초) 그대로다(4단계).
5. 두 후보 목록을 순위로 합친다(합치기, RRF). 번호 질문은 패딩 슬립온이 가져온 3개에 든다(5단계).
6. 합친 순서는 두 목록에 함께 든 청크를 앞에 세워, 겨울 신발 질문에서 패딩 슬립온을 밀어낸다(6단계).
7. 재순위 모델이 질문과 청크를 함께 읽고 후보를 다시 줄 세운다 — 필요한 청크가 앞으로, 검색 시간은 는다(7단계).
8. 다시 줄 세울 후보 수로 찾은 비율과 검색 시간을 맞바꾼다(8단계).
9. 켜고 끄며 부품마다 맡는 몫을 본다(9단계, 만져 보기).

앞 레슨들과 잇는 것:

- 20강(지난 레슨): 점 · 거리 · 구역 2개 · 검색 시간 250밀리초 · 청크 200만 개 · 평가 세트 두 질문(`VECTOR_EVAL`) · 가져올 개수 3 · 가져온 양 380토큰 · 찾은 비율 · 9단계의 번호 질문과 못 찾음 답 → 1 · 3 · 5 ~ 10단계.
- 14강 "글자 그대로 맞대기" → 2단계(키워드 검색을 같은 방법으로 부른다, 20강 9단계 콜아웃이 이미 이 연결을 말했다).
- 19강 머리글 20토큰 · 지시 20토큰 · 메타데이터 → 가져온 양, 1단계 forBuilders.
- 20강 8단계 forBuilders "많이 가져온 뒤 다시 줄 세워 몇 개만 넣는 방법도 있어요" → 7 · 8단계가 그 방법이다.

무대의 사람: 만드는 사람(본문의 "우리", 그림에는 없다), 고객(휴대폰, 넓은 배치만), 챗봇, 검색기 둘(벡터 검색 · 키워드 검색), 합치기, 재순위 모델, 모델.

**번호 질문(이야기의 중심):** "상품 번호 30412 발볼 넓어요?" / "Does product 30412 run wide?" — 필요한 청크 D.

**겨울 신발 질문(20강의 이야기 질문):** "겨울에 신을 발볼 넓은 신발 있어요?" / "Do you have winter shoes for wide feet?" — 필요한 청크 A · D. 화면에서는 "겨울 신발 질문" / "the winter question"으로 부른다(7절).

**답 말풍선(넓은 배치만):**

| 이름 | 글(ko / en) | 단계 |
|---|---|---|
| 못 찾음(20강 그대로) | 말씀하신 상품 번호를 찾지 못했어요. 상담원에게 연결해 드릴게요. / I couldn't find that product number. Let me connect you to an agent. | 1 |
| 못 찾음 · 신발 | 말씀하신 신발을 찾지 못했어요. 상담원에게 연결해 드릴게요. / I couldn't find shoes like that. Let me connect you to an agent. | 3 |
| 번호 답(새) | 상품 번호 30412는 패딩 슬립온이에요. 발볼 넓게 나왔고, 정사이즈로 고르세요. / Product 30412 is the padded slip-ons. They run wide, and true to size is the right pick. | 5 · 8 |
| 빠진 답(20강 그대로) | 스노 부츠가 발볼 넓게 나왔어요. 반 치수 크게 고르세요. / The snow boots run wide. Go half a size up. | 6 |
| 맞는 답(20강 그대로) | 스노 부츠와 패딩 슬립온이 발볼 넓게 나왔어요. … / The snow boots and the padded slip-ons both run wide. … | 7 |

번호 답의 "30412는"은 고정된 글자라 조사 검사에서 뺀다(20강과 같은 예외). 3단계 "못 찾음 · 신발"은 받은 글(공지 · 방한 운동화 · 털 안감 부츠)에 발볼 넓은 겨울 신발이 없어 상담원에 넘기는 답이다 — 지어내지 않는다(4강).

배우는 것(목표 5개, 괄호는 체크되는 단계):

| 단계 | ko | en |
|---|---|---|
| 2 | 키워드 검색은 질문의 낱말이 글자 그대로 든 청크를 찾고, 드문 낱말이 든 청크에 점수를 높게 준다는 것을 알아요 | Know that keyword search finds chunks containing the question's words as written, and scores chunks with rare words higher |
| 3 | 벡터 검색과 키워드 검색은 서로 다른 청크를 놓친다는 것을 말할 수 있어요 | Explain that vector search and keyword search miss different chunks |
| 5 | 합치기는 두 목록의 순위로 몫을 더해 한 목록을 만든다는 것을 알아요 | Know that merging adds up shares from the ranks in two lists to make one list |
| 7 | 재순위 모델은 질문과 청크를 함께 읽고, 받은 후보 안에서 순서를 바꾼다는 것을 알아요 | Know that a reranker reads the question and a chunk together, and reorders only the candidates it gets |
| 8 | 다시 줄 세울 후보 수로 찾은 비율과 검색 시간을 맞바꾼다는 것을 말할 수 있어요 | Explain that the number of candidates to rerank trades recall against search time |

## 2. 지킬 사실

- **20강의 수를 그대로 쓴다.** 벡터 검색 = 20강의 근사 검색, 구역 2개(`searchRegions({ probes: 2 })`), 검색 시간 `searchMs({ chunks: 2,000,000, probes: 2 })` = 250밀리초. 순위 · 거리는 지도 점 47개 기준(20강 2절). 번호 질문에서 D는 5위 · 1.7(`rankOf`). 가져온 양 = Σ(청크 + 머리글 20) + 지시 20(`fetchedTokens`).
- **후보는 검색기마다 4개.** 가져올 개수(3)보다 하나 많게 둔다. 5개로 두면 번호 질문의 벡터 후보에 D(5위)가 들어가 "벡터 검색 + 다시 줄 세우기"만으로 풀려서, 이 견본이 키워드 검색의 몫을 보이지 못한다(12절 3). 실제는 검색기마다 20 ~ 100개 — forBuilders(4단계)가 말한다.
- **키워드 무게와 재순위 점수는 견본 데이터다.** 점의 자리처럼 lib가 표로 정한다(3절). 키워드 점수는 **질문 낱말마다 그 청크에 매인 무게를 더한 값**이고, 무게는 질문과 상관없다(2차 검토 반드시 1 — 처음 초안은 같은 청크 · 같은 낱말에 질문마다 다른 점수를 줬다). 테스트가 지키는 것: 점수 > 0 ⇔ 질문 낱말을 하나 이상 가진 청크, 무게는 드문 낱말일수록 크다(30412 > 겨울 > 발볼 넓- > 신발, 낱말끼리 범위가 겹치지 않음). 계산식(BM25)은 forBuilders에만.
- **30412가 든 청크는 그림에서 D 하나다.** 본문은 "그림의 청크 가운데"로 범위를 좁힌다(200만 개 장터에는 같은 상품의 후기 청크에도 번호가 있을 수 있다).
- **스노 부츠(A) · 패딩 슬립온(D) 청크에는 "겨울" · "신발"이라는 낱말이 없다.** 발볼 넓음은 적혀 있고, 겨울 이야기는 "눈길" · "패딩" 같은 다른 낱말로 한다(lib `CHUNK_TERMS`). 20강의 어느 글도 이와 어긋나지 않는다(20강은 A · D의 청크 글을 보이지 않았다).
- **합치기는 순위만 쓴다(RRF).** 점수 = Σ 1 / (60 + 목록 안 순위). 같은 점수는 나오지 않게 데이터를 골랐다(테스트가 모든 합친 목록에서 엄격한 차례를 확인한다 — 동점 규칙이 필요 없다).
- **재순위 모델은 받은 후보 안에서만 순서를 바꾼다.** 후보 밖의 청크를 올리지 못한다(7단계 콜아웃, lib 테스트: 벡터 + 다시 줄 세우기는 번호 질문 0%).
- **두 검색기는 동시에 돈다.** 검색 시간 = 켠 검색기 가운데 긴 쪽 + 합치기(0) + 다시 줄 세우기(후보 수 × 20밀리초).
- **"찾은 비율"은 20강과 같은 정의다.** 1 ~ 7단계는 그 단계 질문의 값, 8 · 9단계는 평가 세트 두 질문의 평균(20강 4단계 forBuilders "질문마다 잰 값을 평균")이라고 본문이 밝힌다. recall@k는 이 레슨에서 쓰지 않는다.
- **모델은 받은 글만 안다.** 못 찾으면 상담원에 넘긴다(4강 · 20강).
- **돈은 쓰지 않는다**(시간 · 토큰으로 말한다, 20강과 같다).

## 3. 숫자

모두 `src/course/lib/hybrid.ts`에서 센다(테스트 먼저, 10절).

### 상수

| 이름 | 값 | 근거 |
|---|---|---|
| `POOL` | 4 | 검색기마다 후보 수(2절) |
| `FETCH` | 3 | 가져올 개수(20강 처음 값) |
| `PROBES` | 2 | 벡터 검색의 재는 구역 수(20강 7단계) |
| `RRF_OFFSET` | 60 | 합치기 점수 1 / (60 + 순위) — 흔히 쓰는 값 |
| `RERANK_TOP` | 5 | 다시 줄 세울 후보 수(8단계에서 고른다) |
| `KEYWORD_ENTRIES` | 40,000 | 질문 낱말의 청크 목록에 적힌 청크 수(견본) |
| `RERANK_MS_PER` | 20 | 재순위 모델이 후보 하나를 읽는 시간(밀리초, 견본) |

### 시간(견본)

| 부품 | 식 | 값 |
|---|---|---|
| 벡터 검색 | `searchMs({ chunks: STORE.big, probes: 2 })`(20강) | 250밀리초 |
| 키워드 검색 | `KEYWORD_ENTRIES × US_PER_CHUNK ÷ 1000`(20강의 1마이크로초) | 40밀리초 |
| 둘을 동시에 | max(250, 40) | 250밀리초(차례로면 290 — 4단계 본문) |
| 합치기 | 줄 6개의 순위를 더함 | 0밀리초 |
| 다시 줄 세우기 | 후보 수 × 20 | 3개 60 · 5개 100 · 6개 120 |

| 조합 | 검색 시간 |
|---|---|
| 벡터만 | 250 |
| 키워드만 | 40 |
| 벡터 + 키워드 | 250 |
| 셋 다(앞 5개 다시 줄 세움) | 350 |
| 셋 다(앞 6개 = 모두, 7단계) | 370 |
| 셋 다(앞 3개, 8단계 표) | 310 |

### 키워드 검색

낱말(`TermId`, 화면 이름 ko / en): `n30412` "30412" · `wide` "발볼 넓-" / "wide" · `winter` "겨울" / "winter" · `shoes` "신발" / "shoes". 질문의 낱말: 번호 질문 = `n30412` · `wide`, 겨울 신발 질문 = `winter` · `shoes` · `wide`.

| id | 이름 | 낱말 무게(`TERM_WEIGHT`, 질문과 상관없음) | 번호 질문 점수 · 순위 | 겨울 신발 질문 점수 · 순위 |
|---|---|---|---|---|
| D | 패딩 슬립온 | 30412 6.9 · 발볼 넓- 1.7 | **8.6 · 1** | 1.7 · 11 |
| A | 스노 부츠 | 발볼 넓- 2.3 | 2.3 · 2 | 2.3 · 5 |
| N1 | 발볼 넓은 샌들 | 발볼 넓- 2.2 | 2.2 · 3 | 2.2 · 6 |
| N2 | 발볼 넓은 구두 | 발볼 넓- 2.1 | 2.1 · 4 | 2.1 · 7 |
| N3 | 발볼 넓은 등산화 | 발볼 넓- 2.0 | 2.0 · 5 | 2.0 · 8 |
| J | 발볼 넓은 깔창 | 발볼 넓- 1.9 | 1.9 · 6 | 1.9 · 9 |
| F | 어린이 장화 | 발볼 넓- 1.8 | 1.8 · 7 | 1.8 · 10 |
| B | 겨울 신상품 공지 | 겨울 2.5 · 신발 1.6 | — | **4.1 · 1** |
| E | 방한 운동화 | 겨울 2.4 · 신발 1.2 | — | 3.6 · 2 |
| C | 털 안감 부츠 | 겨울 3.0 | — | 3.0 · 3 |
| H | 겨울 배송 공지 | 겨울 2.8 | — | 2.8 · 4 |
| G · I · 흐린 점 | | 없음 | — | — |

- 질문 낱말이 없는 청크는 키워드 검색이 돌려주지 않는다(점수 0, 순위 없음).
- 같은 낱말을 가진 청크끼리의 무게 차이는 "낱말이 그 청크에 자주 나오는 정도"(lib 주석, forBuilders의 BM25 풀이와 잇는다). 같은 청크 · 같은 낱말은 어느 질문에서나 같은 무게다 — D의 발볼 넓- 1.7은 두 질문에서 같다.
- 후보(앞 4개): 번호 질문 **D · A · N1 · N2**, 겨울 신발 질문 **B · E · C · H**.

### 벡터 검색의 후보(20강 lib 그대로, 구역 2개)

| 질문 | 앞 4개(거리) | 5위 |
|---|---|---|
| 번호 | N1 0.4 · N2 0.6 · N3 0.7 · J 0.9 | D 1.7(후보 밖) |
| 겨울 신발 | A 0.6 · C 0.7 · D 0.9 · B 1.1 | E 1.2 |

### 합치기(RRF, 점수 × 1,000)

| 질문 | 차례 | 줄(벡터 순위 · 키워드 순위 → 점수) |
|---|---|---|
| 번호 | N1 · N2 · **D** · A · N3 · J | N1 1 · 3 → 32.266, N2 2 · 4 → 31.754, D — · 1 → 16.393, A — · 2 → 16.129, N3 3 · — → 15.873, J 4 · — → 15.625 |
| 겨울 신발 | B · C · A · E · **D** · H | B 4 · 1 → 32.018, C 2 · 3 → 32.002, A 1 · — → 16.393, E — · 2 → 16.129, D 3 · — → 15.873, H — · 4 → 15.625 |

- 두 목록에 다 든 청크가 앞에 서고, 한 목록에만 든 청크는 그 목록의 순위 차례다. 동점 없음.
- B와 C는 순위 합이 같고(5) 1위를 받은 B가 조금 앞선다 — forBuilders(5단계)에서 "60을 더해 1위가 너무 세지지 않게 하지만, 1위는 여전히 조금 유리해요"로 한 번.

### 다시 줄 세우기(재순위 점수, 견본)

| 질문 | 점수 | 다시 줄 세운 차례(앞 5개 · 앞 6개 같음) | 옮김(`was`) |
|---|---|---|---|
| 번호 | D 0.94 · N1 0.41 · N2 0.38 · A 0.30 · N3 0.27 · J 0.22 | **D** · N1 · N2 · A · N3 · J | D 3 → 1(↑2), N1 1 → 2(↓1), N2 2 → 3(↓1) — 세 줄 |
| 겨울 신발 | A 0.91 · D 0.87 · C 0.52 · E 0.40 · B 0.33 · H 0.08 | **A · D** · C · E · B · H | A 3 → 1(↑2), D 5 → 2(↑3), C 2 → 3(↓1), B 1 → 5(↓4) — 네 줄(12절 8) |

- 필요한 청크가 두 질문 모두에서 다른 후보보다 점수가 높다(테스트).
- 앞 3개만 다시 줄 세우면 겨울 신발 질문의 D(5위)가 후보 밖 → 가져온 3개 A · C · B(50%).

### 조합별 결과(가져올 개수 3)

| 조합 | 번호 질문: 가져온 3개 · 비율 · 토큰 | 겨울 신발 질문: 가져온 3개 · 비율 · 토큰 | 평균 비율 | 평균 토큰 | 시간 |
|---|---|---|---|---|---|
| 벡터만 | N1 · N2 · N3 · 0% · 380 | A · C · D · 100% · 380 | 50% | 380 | 250 |
| 키워드만 | D · A · N1 · 100% · 380 | B · E · C · 0% · 430 | 50% | 405 | 40 |
| 벡터 + 키워드 | N1 · N2 · D · 100% · 380 | B · C · A · 50% · 430 | 75% | 405 | 250 |
| 셋 다 | D · N1 · N2 · 100% · 380 | A · D · C · 100% · 380 | **100%** | 380 | 350 |
| (벡터 + 다시 줄 세움 — 만져 보기 밖) | N1 · N2 · N3 · 0% | A · D · C · 100% | 50% | 380 | 330 |
| (키워드 + 다시 줄 세움 — 만져 보기 밖) | D · N1 · N2 · 100% | C · E · B · 0% | 50% | 405 | 120 |

토큰: 상품 설명 100 + 머리글 20, 공지 150 + 20, 지시 20. 공지가 하나면 430, 셋이 상품이면 380. 평균 토큰 405는 (380 + 430) ÷ 2.

### 다시 줄 세울 후보 수(8단계 표, 셋 다)

| 후보 수 | 검색 시간 | 평균 찾은 비율 |
|---|---|---|
| 3 | 310 | 75% |
| 5 | 350 | 100% |
| 6(모두) | 370 | 100% |

## 4. 지표 칩

20강과 같은 셋, 같은 이름 · 아이콘(12절 1).

| id | 이름 | 아이콘 | 단위 | 좋아지는 쪽 |
|---|---|---|---|---|
| `fetched` | 가져온 양 / Tokens fetched | `file` | 토큰 | 적을수록 |
| `time` | 검색 시간 / Search time | `timer` | 밀리초 | 짧을수록 |
| `recall` | 찾은 비율 / Recall | `pick` | % | 높을수록 |

| 단계 | 질문 | 가져온 양 | 검색 시간 | 찾은 비율 | tone의 기준 |
|---|---|---|---|---|---|
| 1 | 번호 | 380 | 250 | 0% (bad) | 필요한 청크를 못 가져옴 |
| 2 | 번호 | 380 | 40 (good) | 100% (good) | 1단계 |
| 3 | 겨울 신발 | 430 (bad) | 40 | 0% (bad) | 지난 레슨의 벡터 검색(380 · 100%) |
| 4 | 번호 | — | 250 | — | 없음(가져오기 전) |
| 5 | 번호 | 380 | 250 | 100% (good) | 1단계 |
| 6 | 겨울 신발 | 430 (bad) | 250 | 50% (bad) | 지난 레슨의 벡터 검색 |
| 7 | 겨울 신발 | 380 (good) | 370 (bad) | 100% (good) | 6단계 |
| 8 | 평가 세트 평균(그림은 겨울 신발 질문, 앞 3개) | 405 (bad) | 310 (good) | 75% (bad) | 7단계 |
| 9 | 평가 세트 평균 | 벡터 380 · 키워드 405 (bad) · 벡터 + 키워드 405 (bad) · 셋 다 380 | 250 (good) · 40 (good) · 250 (good) · 350 | 50% (bad) · 50% (bad) · 75% (bad) · 100% | 처음 값 "셋 다" |
| 10 | — | — | — | — | |

## 5. 장면

### 물체

> 아래 두 표는 1차 초안이다. 구현한 자리 · 단계마다 보이는 것은 13-3절이 맞다(질문 말풍선 없음, 모델 · 휴대폰은 넓은 배치만, 좁은 배치는 카드를 단계마다 뺌).

| id | 종류 | 넓은 배치(초안) | 좁은 배치(초안) | 내용 · 나오는 단계 |
|---|---|---|---|---|
| `phone` | device | (−40, 480) | 없음(`only:'wide'`) | 고객. 1 ~ 9단계 |
| `vector` | card `near` | (−300, −140) | (−80, −140) | "벡터 검색" / "Vector search", role `data`. 1 ~ 10단계, 2 · 3단계는 `state:'dead'`(꺼 둠) |
| `keyword` | card `search` | (−300, 120) | (−80, 60) | "키워드 검색" / "Keyword search", role `tool`. 2 ~ 10단계 |
| `merge` | card `merge` | (−60, −10) | (110, −40) | "합치기" / "Merge", role `system`. 4 ~ 10단계 |
| `rerank` | card `sort` | (130, −10) | (290, −40) | "재순위 모델" / "Reranker", role `model`. 7 ~ 10단계 |
| `model` | card(`shopModel`) | (320, 150) | (420, 150) | 모델. 1 ~ 9단계(10단계 없음 — 20강처럼 정산표와 자리를 다툴 때) |
| `list` | bars(N3) | [7.4, 0.3](오른쪽 위 빈 자리) | [0.1, 9.9] 폭 가득 | 순위 목록. 1 · 2 · 3 · 5 · 6 · 7 · 8단계 |
| `evalPanel` | panel | [7.4, 0.3], 폭 300 | [0.12, 8.6], 폭 330 | 9단계 "평가 세트의 찾은 비율" 세 줄(질문 둘 + 평균) |
| `ask` | bubble | 휴대폰 위, 폭 210 | 없음 | 번호 질문(1 · 2 · 4 · 5 · 8) · 겨울 신발 질문(3 · 6 · 7) |
| `answer` | bubble | 모델 오른쪽, 폭 240 | 없음 | 1 · 3 · 5 · 6 · 7 · 8단계(1절 표) |
| `panel` | panel | [7.4, 0.3], 폭 330 | [0.12, 8.6], 폭 330 | 10단계 정산표(`stackTight`) |
| `legend` | legend | [0.2, 0.15] | [0.12, 0.12] | 질문 · 청크 · 모델이 쓴 토큰(20강과 같다) |

- **자리 원칙**: 검색기 둘은 왼쪽 뒤에서 앞으로 나란히, 합치기 → 재순위 모델 → 모델이 오른쪽 앞으로 이어지는 한 줄기(아이소메트릭에서 읽는 차례). 카드 자리는 모든 단계에서 같다(나중 단계에 들어오는 카드는 그 자리에 나타날 뿐). 좌표는 초안이고 배치 시험(맞춤 k ≥ 0.5, 겹침 0)으로 고친다.
- **지도는 그리지 않는다.** 20강의 지도(290)와 카드 다섯을 함께 두면 넓은 배치 600 · 654에서 맞춤이 무너진다(8.2 예산의 "섞어 찾기(고침)"도 지도 없이 0.58). 20강과의 이음은 목록 값(거리 0.4 · 0.6 · 0.7, "5위 · 1.7")과 본문이 맡는다.
- **저장소도 그리지 않는다**(20강 4단계부터와 같다). 청크 수는 1단계 본문이 말한다.
- **한 단계에 무거운 카드 하나**(좁은 배치): 목록, 아니면 9단계 평가 패널, 아니면 10단계 정산표. 말풍선은 모두 넓은 배치만.
- **꺼 둔 부품**은 `state:'dead'`(회색 몸) — `ghost`는 "아직 나오지 않은 자리"라 쓰지 않는다(12절 6). 본문이 처음 나올 때(2단계) 한 문장으로 말한다.

**보이는 것(단계 × 물체)**

| 단계 | 휴대폰 · 말풍선 | 벡터 | 키워드 | 합치기 | 재순위 | 모델 | 목록 · 패널 |
|---|---|---|---|---|---|---|---|
| 1 | 넓 | 켬 | — | — | — | 있음 | 목록 |
| 2 · 3 | 넓 | 꺼 둠 | 켬 | — | — | 있음 | 목록 |
| 4 | 넓(질문만) | 켬 | 켬 | 있음 | — | 있음 | 없음 |
| 5 · 6 | 넓 | 켬 | 켬 | 있음 | — | 있음 | 목록 |
| 7 · 8 | 넓 | 켬 | 켬 | 있음 | 있음 | 있음 | 목록 |
| 9 | 넓(질문 없음, 답 없음) | 고른 값 | 고른 값 | 켬 / 꺼 둠 | 켬 / 꺼 둠 | 있음 | 평가 패널 |
| 10 | — | 켬 | 켬 | 있음 | 있음 | — | 정산표 |

### 선

> 선의 끝점 · 다리 선은 13-3절이 맞다. 선에는 이름을 달지 않는다(`ask`의 "질문"도 뺐다 — 13-3).

| 이름 | from → to | 단계 | 이름 글자 |
|---|---|---|---|
| `ask` | phone → model | 1 ~ 8(넓은 배치) | 질문 / question(20강과 같다) |
| `vecDirect` | vector → model | 1 | 없음 |
| `kwDirect` | keyword → model | 2 · 3 | 없음 |
| `vecOut` | vector → merge | 4 ~ 10(9단계는 벡터를 켰을 때만) | 없음 |
| `kwOut` | keyword → merge | 4 ~ 10(9단계는 키워드를 켰을 때만) | 없음 |
| `mergeOut` | merge → model | 4 ~ 6 | 없음 |
| `toRerank` | merge → rerank | 7 ~ 10 | 없음 |
| `rerankOut` | rerank → model | 7 ~ 9 | 없음 |
| `write` | model → phone | 1 · 3 · 5 · 6 · 7 · 8(넓은 배치) | 없음 |

- 9단계는 조작 값과 상관없이 합치기 → 재순위 → 모델 길을 늘 그린다(꺼 둔 부품은 받은 목록을 그대로 넘긴다 — 본문 한 문장). 그래서 조작 값을 바꿔도 선 · 카드 자리가 같다.
- `vecDirect` · `kwDirect`는 합치기 · 재순위 카드가 아직 없는 단계에만 있어, 나중 카드의 바닥을 지나지 않는다.
- 선에는 이름을 달지 않는다(20강의 가져오기 선과 같은 까닭 — 카드 이름 알약과 자리를 다툰다).

### 흐름

| 단계 | 흐름 |
|---|---|
| 1 | 질문(ask) → 청크 ×3(vecDirect) → 못 찾음 답 토큰 |
| 2 | 질문 → 청크 ×3(kwDirect). 답 없음(본문이 찾은 비율만 말한다) |
| 3 | 겨울 신발 질문 → 청크 ×3(kwDirect) → 못 찾음 · 신발 답 |
| 4 | 질문 → 후보 ×4(vecOut)와 후보 ×4(kwOut)가 함께 → `after: [vec, kw]` 청크 ×3(mergeOut). 키워드 묶음은 짧은 늦춤 없이, 벡터 묶음은 0.4초 늦춤(긴 쪽을 그대로 보이기 — 본문 "그림은 느리게") |
| 5 · 6 | 4단계와 같은 두 묶음 → 청크 ×3(mergeOut) → 답 |
| 7 · 8 | 두 묶음 → `after` 후보 ×5(toRerank, 8단계) · ×6(7단계) → 청크 ×3(rerankOut) → 답 |
| 9 | 켠 검색기의 묶음만 → toRerank → rerankOut. 답 없음 |
| 10 | 정지 |

### 순위 목록의 단계별 상태

줄 id 앞머리는 단계 1 ~ 8에 `vn` · `kn` · `kw` · (4단계 목록 없음) · `mn` · `w` · `w` · `w3`이다 — **같은 id는 옮겨 가는 줄이 되므로**, 움직임을 뜻하는 6 → 7단계만 id가 겹친다(1 → 2단계의 D, 7 → 8단계의 A · D가 다른 그림인데 움직여 보이지 않게, 테스트).

| 단계 | 제목(ko / en) | 줄(값) | 꼬리표 | numbered | cutAfter | mark | was | bars |
|---|---|---|---|---|---|---|---|---|
| 1 | 번호 질문 · 벡터 검색 / Number question · vector search | N1 0.4 · N2 0.6 · N3 0.7 · D "5위 · 1.7" / "#5 · 1.7" | 없음 | 없음 | 3 | D miss | — | 있음(`barP`) |
| 2 | 번호 질문 · 키워드 검색 / Number question · keyword search | D 8.6 · A 2.3 · N1 2.2 · N2 2.1 | 없음 | 있음 | 3 | D hit | — | 있음(점수 ÷ 8.6) |
| 3 | 겨울 신발 질문 · 키워드 검색 | B 4.1 · E 3.6 · C 3.0 · A "5위 · 2.3" · D "11위 · 1.7" | 없음 | 없음 | 3 | A · D miss | — | `false`(넓은 "11위 · 1.7" 줄 — 20강 6단계와 같은 까닭) |
| 5 | 번호 질문 · 합친 목록 / Number question · merged list | N1 ×2 · N2 ×2 · D ×1 · A ×1 · N3 ×1 · (외 1) | [벡터 1][키워드 3] · [벡터 2][키워드 4] · [키워드 1] · [키워드 2] · [벡터 3] | 있음 | 3 | D hit | — | `false` |
| 6 | 겨울 신발 질문 · 합친 목록 | B ×2 · C ×2 · A ×1 · E ×1 · D ×1 · (외 1) | [벡터 4][키워드 1] · [벡터 2][키워드 3] · [벡터 1] · [키워드 2] · [벡터 3] | 있음 | 3 | A hit, D miss | — | `false` |
| 7 | 겨울 신발 질문 · 다시 줄 세운 목록 / Winter question · reranked list | A 0.91 · D 0.87 · C 0.52 · E 0.40 · B 0.33 · (외 1) | 없음 | 있음 | 3 | A · D hit | A 3 · D 5 · C 2 · E 4 · B 1 | `false` |
| 8 | 겨울 신발 질문 · 앞 3개만 다시 줄 세움 / Winter question · top 3 reranked | A 0.91 · C 0.52 · B 0.33 · E "—" · D "—" · (외 1) | 없음 | 있음 | 3 | A hit, D miss | A 3 · C 2 · B 1 · E 4 · D 5 | `false` |

- 값 글자: 거리 소수 한 자리(20강), 키워드 점수 소수 한 자리, 재순위 점수 소수 두 자리. 합친 줄은 꼬리표가 검색기와 순위를 함께 말하고("벡터 1" · "키워드 3", 2차 검토), 값 칸은 그 청크가 든 목록 수 "×2" · "×1"(두 언어 같음)이다 — 값 칸을 비우면 엔진이 막대 몫을 "0%"로 적는다(구현 뒤 화면에서 찾음). 5단계 본문이 "×2는 두 목록에 다 든 청크"라고 말한다. 다시 줄 세우지 않은 줄(8단계 4 ~ 6위)은 "—".
- 꼬리표(`BarTag`)는 합친 목록(5 · 6단계)에만: 벡터 `{ text: 벡터 N / Vector N, short: 벡N / VN, role: 'data' }`, 키워드 `{ text: 키워드 N / Keyword N, short: 키N / KN, role: 'tool' }` — 카드의 역할 색과 같다. 둘 다면 [벡터][키워드] 차례. 다시 줄 세운 목록(7 · 8단계)은 꼬리표를 떼고 `was` 화살 글자만 둔다(줄 폭, 13-3).
- `maxRows`: 넓 5 · 좁 5. 합친 목록은 6줄이라 "외 1"(J · H). `cutAfter` 3은 보이는 줄 안.
- `was`는 늘 그 질문의 합친 목록 순위다(테스트). 8단계는 6 · 7단계와 같은 겨울 신발 질문을 앞 3개만 다시 줄 세운 그림이라 id 앞머리를 `w3-`로 바꿔 7 → 8단계에서 줄이 옮겨 가 보이지 않게 한다.
- 7단계에서 B는 1 → 5로 내려가고(↓4), H(6위)는 "외 1" 안에 남는다.

### 9단계 평가 패널

| 줄 | ko | en | 값 |
|---|---|---|---|
| 1 | 상품 번호 30412 | Product 30412 | 고른 조합의 번호 질문 비율 |
| 2 | 발볼 넓은 겨울 신발 | Winter shoes, wide fit | 겨울 신발 질문 비율 |
| 3(`strong`) | 평균 | Average | 칩과 같은 값 |

제목 "평가 세트의 찾은 비율" / "Recall on the eval set", `stackTight`.

### 10단계 정산표

| 이름 | 값(ko / en) |
|---|---|
| 벡터 검색 | 뜻이 가까운 청크, 250밀리초 / Close in meaning, 250 ms |
| 키워드 검색 | 같은 낱말이 든 청크, 40밀리초 / Same words, 40 ms |
| 합치기 | 순위로 몫을 더해요 / Adds shares by rank |
| 다시 줄 세우기 | 앞 5개, 100밀리초 / Top 5, 100 ms |
| 가져올 개수 | 3개, 380토큰 / 3, 380 tokens |

폭 330, `stackTight`, `word: true`(20강과 같다).

## 6. 단계

| # | 짧은 이름 | 종류 | 제목(ko / en) | 칩 |
|---|---|---|---|---|
| 1 | 상품 번호 / Product number | problem | 벡터 검색만으로는 상품 번호를 못 찾아요 / Vector search alone can't find a product number | 380 · 250 · 0% |
| 2 | 키워드 검색 / Keyword search | technique | 키워드 검색은 30412가 든 청크를 1위로 찾아요 / Keyword search puts the chunk with 30412 first | 380 · 40 · 100% |
| 3 | 키워드의 빈틈 / Keyword gap | problem | 키워드 검색만으로는 겨울 신발 질문을 놓쳐요 / Keyword search alone misses the winter question | 430 · 40 · 0% |
| 4 | 함께 돌리기 / Run both | setup | 두 검색기를 동시에 돌려요 / Run both searchers at the same time | — · 250 · — |
| 5 | 합치기 / Merge | technique | 두 목록을 순위로 합쳐요 / Merge the two lists by rank | 380 · 250 · 100% |
| 6 | 합친 뒤 / After merging | problem | 합치기만 하면 겨울 신발 질문에서 패딩 슬립온이 밀려요 / Merging alone pushes the padded slip-ons out on the winter question | 430 · 250 · 50% |
| 7 | 다시 줄 세우기 / Rerank | solution | 재순위 모델이 후보를 다시 줄 세워요 / A reranker puts the candidates in a new order | 380 · 370 · 100% |
| 8 | 후보 수 / Candidates | tradeoff | 다시 줄 세울 후보 수를 골라요 / Choose how many candidates to rerank | 380 · 350 · 100% |
| 9 | 켜고 끄기 / On and off | insight | 부품을 켜고 끄며 견줘 봐요 / Turn the parts on and off and compare | 고른 값 |
| 10 | 복습 / Recap | recap | 섞어 찾고 다시 줄 세우기 / Hybrid search and reranking | — |

목표가 체크되는 단계: 2 · 3 · 5 · 7 · 8. 수사 의문 · 대조 정규식 적중 0(20강의 `KO_CONTRAST` · `EN_CONTRAST`로 초안을 확인하며 고쳤다 — "만 보고 … 않아요", "아니라서", "is the" 꼴을 피했다).

### 단계별 글(초안)

수는 모두 lib에서 끼운다(아래 글의 수는 그 값). 영어는 줄임말을 쓰는 꼴로 통일한다(can't · doesn't · it's · they're · don't).

**1. 상품 번호 (problem)**

- ko 1: `지난 레슨 끝에서 한 고객이 <b>"상품 번호 30412 발볼 넓어요?"</b>라고 물었어요. 30412는 패딩 슬립온의 번호이고, 패딩 슬립온 청크에 그대로 적혀 있어요.`
- ko 2: `벡터 검색은 질문 점에서 가까운 청크를 가져와요. 질문 점이 발볼 이야기 쪽에 놓여서, 가까운 3개는 발볼 넓은 샌들 · 구두 · 등산화예요. 패딩 슬립온은 1.7 떨어진 5위라 가져올 개수 밖이고, 챗봇은 상담원에게 넘기는 답을 보냈어요. 찾은 비율은 0%예요.`
- ko 3: `이 레슨은 글자로 찾는 검색을 하나 더 두고, 두 검색의 결과를 합쳐 다시 줄 세워요. 청크는 지난 레슨처럼 200만 개이고, 수는 모두 설명을 위한 견본이에요.`
- en 1: `At the end of the last lesson, a customer asked, <b>"Does product 30412 run wide?"</b> The number 30412 belongs to the padded slip-ons, and it's written right there in their chunk.`
- en 2: `Vector search fetches the chunks closest to the question point. The question point lands among the wide-fit chunks, so the 3 closest are the wide sandals, the wide dress shoes and the wide hiking boots. The padded slip-ons are number 5, 1.7 away, outside the chunks fetched, and the chatbot handed the customer to an agent. Recall is 0%.`
- en 3: `This lesson adds a second search that matches text, then merges the two results and reranks them. The store still holds 2 million chunks, and all the numbers are examples.`
- 콜아웃 `insight`: `임베딩은 글의 뜻을 옮겨서, 뜻이 거의 없는 번호는 질문 점의 자리를 거의 바꾸지 못해요.` / `An embedding carries the meaning of the text, and a number with almost no meaning barely moves the question point.`
- forBuilders: `벡터 검색이 흔히 놓치는 질문은 상품 번호 · 주문 번호 · 상품 이름 · 드문 낱말이에요. 실제 질문 기록에서 못 찾음으로 끝난 질문을 모아 평가 세트에 더해 두면, 이 레슨의 방법을 붙인 뒤 나아졌는지 잴 수 있어요. 번호처럼 꼴이 정해진 글은 열아홉 번째 레슨의 메타데이터로 걸러도 돼요.` / en 같은 뜻.
- 바뀐 것: `+ 고객의 휴대폰 · 벡터 검색 · 모델`, `+ 목록: 벡터 검색의 가까운 3개와 금 아래의 놓친 패딩 슬립온`, `+ 말풍선: 번호 질문, 챗봇의 못 찾음 답`.

**2. 키워드 검색 (technique)**

- ko 1: `키워드 검색은 질문의 낱말이 글자 그대로 든 청크를 찾아요. 열네 번째 레슨의 글자 그대로 맞대기와 같은 방법이에요. 낱말마다 그 낱말이 든 청크를 미리 적어 두고, 질문이 오면 질문 낱말의 목록만 읽어요.`
- ko 2: `점수는 드문 낱말이 든 청크일수록, 질문의 낱말이 자주 나오는 청크일수록 높아요. 그림의 청크 가운데 30412가 든 것은 패딩 슬립온 하나라서, 이 청크가 8.6점으로 1위예요. 앞의 3개를 가져오니 찾은 비율은 100%예요.`
- ko 3: `질문 낱말이 든 청크는 4만 개쯤이라 검색 시간은 40밀리초예요. 이번에는 벡터 검색을 꺼 두었고, 꺼 둔 부품은 회색으로 그렸어요.`
- en 1: `Keyword search finds chunks that contain the question's words exactly as written. It's the same idea as the exact-text match in the fourteenth lesson. For each word, it keeps a list of the chunks that contain it, and when a question comes in, it reads only the lists for the question's words.`
- en 2: `A chunk scores higher when it has rare words from the question, and when those words show up often in it. Among the chunks in the picture, only the padded slip-ons contain 30412, so that chunk comes first with a score of 8.6. Fetching the top 3 brings recall to 100%.`
- en 3: `About 40,000 chunks contain the question's words, so search time is 40 ms. Vector search is turned off for now, and parts that are off are drawn in gray.`
- 콜아웃 `tip`: `키워드 검색은 뜻을 보지 않아서, 질문과 같은 낱말이 든 청크만 찾아요.` / `Keyword search doesn't look at meaning, so it finds only chunks that share the question's words.`
- forBuilders: `키워드 검색에는 흔히 BM25를 써요. 드문 낱말일수록, 한 청크에 자주 나올수록 점수를 주고, 자주 나와도 점수가 끝없이 오르지는 않게 눌러요. 낱말에서 청크 목록을 찾는 이 구조를 역색인(inverted index)이라고 해요. 한국어는 "넓어요" · "넓음"이 다른 글자라서, 형태소 분석기로 낱말을 기본꼴로 나눠 두어야 같은 낱말로 맞대요. 상품 번호처럼 붙여 쓰는 글은 몇 글자씩 끊어 담는 방법도 써요.` / en 같은 뜻.
- 바뀐 것: `+ 키워드 검색`, `~ 벡터 검색: 꺼 둠(회색)`, `~ 목록: 키워드 점수 순 4줄, 앞 3개에서 금`, `- 못 찾음 답`.

**3. 키워드의 빈틈 (problem)**

- ko 1: `이번에는 지난 레슨의 처음 질문을 키워드 검색으로 찾아요. 고객은 <b>"겨울에 신을 발볼 넓은 신발 있어요?"</b>라고 물었어요.`
- ko 2: `앞에 선 청크는 겨울 신상품 공지 · 방한 운동화 · 털 안감 부츠예요. 질문의 "겨울" · "신발" 같은 낱말이 여러 번 나오는 글이에요. 필요한 청크인 스노 부츠와 패딩 슬립온은 5위 · 11위로 밀렸어요. 두 청크에는 발볼 넓음이 적혀 있고, 겨울 이야기는 눈길 · 패딩 같은 다른 낱말로 해서 질문과 겹치는 낱말이 하나예요.`
- ko 3: `찾은 비율은 0%로 떨어졌고, 받은 글에 맞는 신발이 없어 챗봇은 상담원에게 넘기는 답을 보냈어요. 겨울 신상품 공지는 150토큰짜리라 가져온 양은 430토큰이에요. 지난 레슨의 벡터 검색은 이 질문에서 두 청크를 다 찾았어요.`
- en 1: `This time, keyword search takes the first question from the last lesson. The customer asked, <b>"Do you have winter shoes for wide feet?"</b>`
- en 2: `The chunks at the top are the winter arrivals notice, the insulated sneakers and the fleece-lined boots, which use the question's words like "winter" and "shoes" again and again. The needed chunks, the snow boots and the padded slip-ons, fall to number 6 and number 7. Those two say the fit is wide and talk about winter with other words, like snow and padding, so they share one word with the question.`
- en 3: `Recall drops to 0%, and with no matching shoes in what it got, the chatbot handed the customer to an agent. The winter arrivals notice is a 150-token notice, so 430 tokens are fetched. In the last lesson, vector search found both chunks for this question.`
- 콜아웃 `insight`: `벡터 검색은 뜻으로, 키워드 검색은 글자로 찾아서 둘은 서로 다른 청크를 놓쳐요.` / `Vector search finds by meaning and keyword search finds by text, so each one misses different chunks.`
- forBuilders: `같은 뜻을 다른 낱말로 쓰면 키워드 검색은 찾지 못해요. 비슷한 말 목록으로 질문 낱말을 넓히는 방법이 있지만, 목록을 늘 손봐야 해요. 공지처럼 질문 낱말을 되풀이하는 글이 앞에 서면 출처 메타데이터로 거르거나 점수를 낮춰요.` / en 같은 뜻.
- 바뀐 것: `~ 말풍선: 겨울 신발 질문과 못 찾음 답`, `~ 목록: 앞 3개와 금 아래의 놓친 스노 부츠 · 패딩 슬립온`.

**4. 함께 돌리기 (setup)**

- ko 1: `번호 질문으로 돌아와 두 검색기를 함께 써요. 챗봇은 같은 질문을 벡터 검색과 키워드 검색에 동시에 보내고, 검색기마다 앞의 청크 4개를 후보로 받아요. 이렇게 두 검색을 함께 쓰는 방법을 섞어 찾기라고 불러요.`
- ko 2: `두 검색은 동시에 돌아서, 검색 시간은 더 오래 걸리는 벡터 검색의 250밀리초 그대로예요. 하나씩 차례로 돌리면 40밀리초가 더 들어요. 두 후보 목록은 합치기로 모이고, 어떻게 합치는지는 다음 단계에서 봐요. 그림은 눈으로 따라갈 수 있게 느리게 그렸어요.`
- en 1: `Back to the number question, now with both searchers. The chatbot sends the same question to vector search and keyword search at once, and each searcher hands back its top 4 chunks as candidates. Using both searches together like this is called hybrid search.`
- en 2: `Since the two run at the same time, search time stays at the 250 ms vector search takes. Running them one after the other would add 40 ms. The two candidate lists meet at the merge step, which the next step covers. The picture runs slower than this so you can follow it.`
- 콜아웃 `tip`: `키워드 검색은 질문 낱말의 목록만 읽어서, 벡터 검색보다 먼저 끝나요.` / `Keyword search reads only the lists for the question's words, so it finishes before vector search.`
- forBuilders: `두 검색은 비동기로 함께 부르고, 둘 다 돌아오면 합쳐요. 검색기마다 후보는 흔히 20 ~ 100개를 받아요. 이 견본은 그림에 들어가게 4개만 받았어요. 검색기마다 거르는 조건(메타데이터)을 따로 걸 수도 있어요.` / en 같은 뜻.
- 바뀐 것: `~ 벡터 검색: 다시 켬`, `+ 합치기`, `+ 벡터 검색 → 합치기, 키워드 검색 → 합치기: 후보 4개씩`, `- 목록 · 답 말풍선`.

**5. 합치기 (technique)**

- ko 1: `벡터 검색의 값은 거리이고 키워드 검색의 값은 점수라서, 두 값을 그대로 더할 수 없어요. 그래서 합치기는 순위만 써요. 목록마다 순위가 높을수록 점수를 많이 주고, 두 목록의 점수를 더해요.`
- ko 2: `두 목록에 다 든 청크는 점수를 두 번 받아 앞에 서요. 발볼 넓은 샌들은 벡터 1위 · 키워드 3위라 합친 목록의 1위예요. 패딩 슬립온은 키워드 목록에만 들었지만 그 목록의 1위라서, 합친 목록의 3위에 들었어요.`
- ko 3: `앞의 3개를 가져오니 패딩 슬립온이 들어와 찾은 비율은 100%가 됐고, 챗봇은 30412의 발볼을 답했어요. 줄 끝의 꼬리표는 그 청크를 어느 검색기가 찾았는지 보여요.`
- en 1: `Vector search gives distances and keyword search gives scores, so the two can't be added as they are. Merging uses ranks alone. Each list gives more points to higher ranks, and the points from the two lists are added up.`
- en 2: `A chunk in both lists gets points twice and moves up. The wide sandals are number 1 in vector search and number 3 in keyword search, so they're first in the merged list. The padded slip-ons appear only in the keyword list, but as number 1 there, they make it to third.`
- en 3: `Fetching the top 3 now brings in the padded slip-ons, recall reaches 100%, and the chatbot answers about the fit of 30412. The tags at the end of each row show which searcher found that chunk.`
- 콜아웃 `insight`: `합치기는 순위만 써서, 재는 단위가 다른 두 검색의 결과도 한 목록으로 묶어요.` / `Merging uses ranks alone, so it can combine two searches that measure in different units.`
- forBuilders: `이 방법을 RRF(reciprocal rank fusion)라고 해요. 청크마다 목록별로 1 ÷ (60 + 순위)를 더해요. 60을 더해 1위가 너무 세지지 않게 하지만, 1위는 여전히 조금 유리해요. 검색기마다 무게를 달리 줄 수도 있고, 두 점수를 0 ~ 1로 맞춰 무게를 두어 더하는 방법도 있어요. 합치는 데는 1밀리초도 들지 않아요.` / en 같은 뜻.
- 바뀐 것: `+ 목록: 합친 목록(줄 끝에 찾은 검색기 꼬리표)`, `+ 합치기 → 모델: 앞 3개`, `+ 말풍선: 번호 질문의 답`.

**6. 합친 뒤 (problem)**

- ko 1: `같은 방법으로 겨울 신발 질문을 찾았어요. 겨울 신상품 공지가 벡터 4위 · 키워드 1위로 두 목록에 다 들어서 합친 목록의 1위가 됐어요. 털 안감 부츠도 두 목록에 다 들어 2위예요.`
- ko 2: `패딩 슬립온은 벡터 목록에만 3위로 들어서, 합친 목록에서는 5위로 밀렸어요. 가져온 3개에 스노 부츠는 들었고 패딩 슬립온은 빠져서, 찾은 비율은 50%이고 답에서도 패딩 슬립온이 빠졌어요.`
- ko 3: `합치기는 순위로 점수를 매기고, 청크의 글은 읽지 않아요.`
- en 1: `The winter question goes through the same steps. The winter arrivals notice is number 4 in vector search and number 1 in keyword search, so it ends up first in the merged list. The fleece-lined boots are in both lists too and come second.`
- en 2: `The padded slip-ons are in the vector list alone, at number 3, so they fall to fifth in the merged list. The snow boots make the top 3 and the padded slip-ons miss it, so recall is 50% and the answer leaves them out.`
- en 3: `Merging scores chunks by rank, and it doesn't read their text.`
- 콜아웃 `warn`: `두 목록에 함께 든 청크가 앞에 서므로, 합친 차례 그대로 가져오면 필요한 청크가 밀릴 수 있어요.` / `Chunks found by both searchers move to the front, so fetching in merged order can push a needed chunk out.`
- forBuilders: `합친 결과도 평가 세트로 재요. 검색기의 무게나 후보 수를 바꾸면 이 차례가 달라져요. 이 견본에서는 공지가 앞에 섰는데, 실제 서비스에서도 질문 낱말을 되풀이하는 글이 합친 목록 위로 자주 올라와요.` — 조사 검사: "섰는데" — "-는데" 한 레슨 세 번 안에서 센다. / en 같은 뜻.
- 바뀐 것: `~ 말풍선: 겨울 신발 질문과 빠진 답`, `~ 목록: 겨울 신발 질문의 합친 목록, 금 아래의 놓친 패딩 슬립온`.

**7. 다시 줄 세우기 (solution)**

- ko 1: `재순위 모델은 질문과 청크 하나를 함께 읽고, 그 청크가 질문에 맞는 정도를 0 ~ 1 점수로 매기는 작은 모델이에요. 답을 쓰는 모델과는 따로 돌아가요. 임베딩 모델은 질문과 청크를 하나씩 따로 임베딩으로 바꿨고, 재순위 모델은 둘을 함께 읽어요.`
- ko 2: `합친 목록의 후보 6개를 이 점수로 다시 줄 세웠어요. 스노 부츠가 3위에서 1위로, 패딩 슬립온이 5위에서 2위로 올라왔고, 겨울 신상품 공지는 5위로 내려갔어요.`
- ko 3: `가져온 3개에 필요한 두 청크가 다 들어 찾은 비율은 100%이고, 가져온 양도 380토큰으로 줄었어요. 그 대신 후보 하나에 20밀리초씩 120밀리초가 더 들어서, 검색 시간은 370밀리초가 됐어요.`
- en 1: `A reranker is a small model that reads the question and one chunk together and scores how well the chunk fits, from 0 to 1. It runs separately from the model that writes answers. The embedding model turned the question and each chunk into embeddings separately, and the reranker reads the two together.`
- en 2: `The 6 candidates in the merged list were reranked by this score. The snow boots move from third to first, the padded slip-ons from fifth to second, and the winter arrivals notice drops to fifth.`
- en 3: `Both needed chunks are in the top 3, so recall is 100%, and tokens fetched drop to 380. Reranking takes 20 ms per candidate, 120 ms more in all, so search time grows to 370 ms.`
- 콜아웃 `insight`: `재순위 모델은 받은 후보 안에서만 순서를 바꿔요. 후보에 없는 청크는 올리지 못해요.` / `A reranker only reorders the candidates it gets. It can't bring up a chunk that isn't among them.`
- forBuilders: `질문과 청크를 함께 읽는 재순위 모델을 크로스 인코더(cross-encoder)라고 해요. 임베딩 모델처럼 따로 읽는 쪽은 바이 인코더(bi-encoder)예요. 함께 읽어 더 잘 가리지만, 청크마다 새로 읽어서 미리 만들어 둘 수 없어요. 답을 쓰는 모델에게 점수를 매기게 할 수도 있어요. 이 견본에서 벡터 검색만 켜고 다시 줄 세우면 번호 질문의 후보에 패딩 슬립온이 없어서 찾은 비율은 0% 그대로예요.` / en 같은 뜻.
- 바뀐 것: `+ 재순위 모델, 합치기 → 재순위 모델 → 모델`, `~ 목록: 다시 줄 세운 목록(옮겨 간 줄에 ↑ · ↓)`, `~ 말풍선: 맞는 답`, `~ 지표 칩: 가져온 양 380토큰(좋아짐) · 검색 시간 370밀리초(나빠짐) · 찾은 비율 100%(좋아짐)`.
- 줄의 움직임: 6 → 7단계에서 같은 id가 자리를 바꾼다(translateY 420ms). 옮겨 가는 줄 넷(12절 8).

**8. 후보 수 (tradeoff)**

- ko 1: `다시 줄 세우는 시간은 후보 수만큼 늘어요. 합친 목록의 앞 3개만 다시 줄 세우면 60밀리초, 5개면 100밀리초, 6개 모두면 120밀리초예요.`
- ko 2: `찾은 비율을 평가 세트의 두 질문으로 재서 평균하면, 앞 3개만 할 때는 75%예요. 겨울 신발 질문의 패딩 슬립온이 합친 목록의 5위라 후보에 들지 못해서예요. 이 견본에서는 5개면 두 질문 모두 100%라서, 앞 5개만 다시 줄 세워요. 검색 시간은 350밀리초예요.`
- ko 3: `그림은 번호 질문의 결과예요. 합친 목록에서 3위였던 패딩 슬립온이 1위로 올라왔어요.`
- en 1: `Reranking time grows with the number of candidates: 60 ms for the top 3 of the merged list, 100 ms for the top 5 and 120 ms for all 6.`
- en 2: `Measure recall on the two questions in the eval set and average it, and reranking only the top 3 gives 75%. The padded slip-ons are fifth in the merged list for the winter question, so they never become candidates. In this example, the top 5 are enough for 100% on both questions, so the chatbot reranks the top 5. Search time is 350 ms.`
- en 3: `The picture shows the number question. The padded slip-ons, third in the merged list, move up to first.`
- 표(설명 칸, `captionHidden`): 캡션 "다시 줄 세울 후보" / "Candidates to rerank", 머리 [다시 줄 세울 후보 / Candidates] · [검색 시간(밀리초) / Time (ms)] · [찾은 비율(두 질문 평균) / Recall (average)], 줄 3 · 310 · 75% / 5 · 350 · 100% / 6 · 370 · 100%.
- 콜아웃 `insight`: `다시 줄 세울 후보가 많을수록 필요한 청크를 덜 놓치고, 검색 시간은 늘어요.` / `More candidates to rerank means fewer needed chunks missed, and more search time.`
- forBuilders: `다시 줄 세울 후보 수는 흔히 <code>top_n</code>이라는 설정이에요. 실제로는 20 ~ 100개를 다시 줄 세우는 일이 많고, 시간은 후보 수와 청크 길이에 따라 늘어요. 여러 후보를 한 번에 묶어 읽게 하고, p95 검색 시간을 따로 기록해요.` / en 같은 뜻.
- 바뀐 것: `~ 말풍선: 번호 질문과 답`, `~ 목록: 앞 5개를 다시 줄 세운 번호 질문의 목록`, `+ 설명 칸의 표: 다시 줄 세울 후보 셋`, `~ 지표 칩: 검색 시간 350밀리초(좋아짐)`.

**9. 켜고 끄기 (insight, 만져 보기)**

- ko 1: `그림 아래 만져 보기의 "켜 둔 부품"에서 벡터 · 키워드 · 벡터 + 키워드 · 셋 다 가운데 하나를 고를 수 있어요. 셋 다를 고르면 벡터 검색 · 키워드 검색 · 재순위 모델을 모두 켜요.`
- ko 2: `지표 칩의 찾은 비율과 가져온 양은 평가 세트의 두 질문을 평균한 값이에요. 회색 부품은 꺼 둔 것이고, 꺼 둔 합치기와 재순위 모델은 받은 목록을 그대로 넘겨요.`
- ko 3: `벡터만 켜면 번호 질문을, 키워드만 켜면 겨울 신발 질문을 놓쳐서 둘 다 50%예요. 둘을 합치면 75%, 셋 다 켜면 100%이고, 검색 시간은 250밀리초에서 350밀리초로 늘어요.`
- en 1: `In Try it, under the picture, you can set "Parts on" to Vector, Keyword, Vector + keyword or All three. All three turns on vector search, keyword search and the reranker.`
- en 2: `In the metric chips, recall and tokens fetched are averages over the two questions in the eval set. Parts that are off are drawn in gray, and a merge step or reranker that's off passes its list along unchanged.`
- en 3: `Vector alone misses the number question and keyword alone misses the winter question, so each gets 50%. Merging the two gets 75%, and all three get 100%, with search time going from 250 ms to 350 ms.`
- 표: 캡션 "켜 둔 부품" / "Parts on", 머리 [켜 둔 부품] · [번호 질문(찾은 비율)] · [겨울 신발 질문(찾은 비율)] · [검색 시간(밀리초)], 줄 4개(3절 표의 값).
- 만져 보기: `{ type: 'choice', id: 'parts', label: 켜 둔 부품 / Parts on, options: vector 벡터 / Vector · keyword 키워드 / Keyword · both 벡터 + 키워드 / Vector + keyword · all 셋 다 / All three, initial: 'all' }`.
- 알림(announce): `켜 둔 부품: 벡터 + 키워드. 찾은 비율 75%, 검색 시간 250밀리초, 가져온 양 405토큰.` / `Parts on: Vector + keyword. Recall 75%, search time 250 ms, 405 tokens fetched.` — "75%," 수 뒤 조사 없음.
- 콜아웃 `insight`: `섞어 찾기는 놓치는 청크를 줄이고, 다시 줄 세우기는 가져올 개수를 늘리지 않고 필요한 청크를 앞으로 올려요.` / `Hybrid search misses fewer chunks, and reranking moves the needed ones up without fetching more.`
- forBuilders: `부품을 하나씩 빼며 평가 세트로 재 보면 부품마다의 몫이 보여요. 다시 줄 세우기 전의 후보에 필요한 청크가 들었는지와, 가져온 청크에 들었는지를 따로 기록하면 어느 단계에서 놓쳤는지 알 수 있어요.` / en 같은 뜻.
- 바뀐 것: `+ 만져 보기: 켜 둔 부품(처음은 셋 다)`, `~ 카드: 꺼 둔 것은 회색`, `+ 패널: 평가 세트의 찾은 비율`, `+ 설명 칸의 표: 켜 둔 부품 넷`, `- 목록 · 말풍선`.

**10. 복습 (recap)**

- ko 1: `벡터 검색만 쓰자 번호 질문의 패딩 슬립온이 5위라 빠졌어요. 키워드 검색이 30412로 그 청크를 1위로 찾았고, 두 목록을 순위로 합치자 가져온 3개에 들었어요.`
- ko 2: `합친 차례는 겨울 신발 질문에서 패딩 슬립온을 밀어냈어요. 재순위 모델이 앞 5개를 다시 줄 세워 두 질문 모두 100%가 됐고, 검색 시간은 250밀리초에서 350밀리초로 늘었어요.`
- ko 3: `검색기마다 후보 수 · 다시 줄 세울 후보 수 · 가져올 개수는 평가 세트로 재 보고 골라요.`
- en 1: `With vector search alone, the padded slip-ons were number 5 on the number question and didn't make the cut. Keyword search found that chunk first through 30412, and merging the two lists by rank put it in the top 3.`
- en 2: `On the winter question, merged order pushed the padded slip-ons out. The reranker reordered the top 5, both questions reached 100%, and search time went from 250 ms to 350 ms.`
- en 3: `Choose the candidates per searcher, the number to rerank and the chunks to fetch by trying them on the eval set.`
- 콜아웃 `next`: 20강 10단계와 같은 꼴 — `04의 다른 레슨은 아직 준비 중이에요. 다음 레슨은 05 도구와 에이전트의 "도구 쓰기"예요.` / `The other lessons in 04 are still being written. The next lesson is "Using tools" in 05, Tools and agents.` — 제목은 `nextReadyLessonMeta({ id: 'hybrid-rerank', track: 'builder' })`(04의 RAG 한 바퀴가 준비 중이라 모든 길에서 tool-use). 22강이 들어온 뒤로는 만드는 사람 길에서 `rag-end-to-end`가 되어, 콜아웃은 `만드는 사람 길의 다음 레슨은 같은 04의 "RAG 한 바퀴" 레슨이에요.` / `On the Builders path, the next lesson is "RAG end to end" in 04.`이고 다음 버튼은 만드는 사람 길만 "다음: RAG 한 바퀴"다(설계 7-21).
- forBuilders: `실제 서비스는 검색기의 후보 수 · 합치는 무게 · 다시 줄 세울 후보 수 · 가져올 개수를 함께 정해요. 평가 세트의 찾은 비율과 p95 검색 시간을 나란히 놓고 골라요.` / en 같은 뜻.
- 바뀐 것: `- 휴대폰 · 말풍선 · 목록 · 모델 · 패널, 휴대폰과 모델의 선`, `+ 표: 섞어 찾고 다시 줄 세우기`, `~ 지표 칩: 모두 —`.

### 글 점검 메모

- "-는데"는 6단계 forBuilders 하나(세 번 안).
- "꺼 둔 것이고"(9단계)는 "~는 것이에요"가 아니다. 그래도 걸리면 "회색 부품은 꺼 두었고"로.
- 의인화 정규식: "재순위 모델이 … 읽어요 · 매겨요"는 모델 · 챗봇 주어의 금지 동사(알아요 · 판단 · 생각 · 이해 …)가 아니다. "가리다"(forBuilders "더 잘 가리지만")는 판단으로 읽히면 "더 잘 줄 세우지만"으로.
- 영어 "just" · "simply" 없음, 줄표 잇기 없음. 수사 의문은 따옴표 안의 고객 질문뿐.
- 수 뒤 조사: "0%예요" · "8.6점으로" · "1위예요"처럼 수 바로 뒤에 바뀌는 조사가 오지 않는다(테스트가 20강 정규식으로 본다, "30412" · "p95" · "0 ~ 1" 예외).

## 7. 낱말(`docs/writing.md`에 새 7.23절로 더할 것)

| 쓰는 말 | 영어 | 쓰지 않는 말 | 비고 |
|---|---|---|---|
| 키워드 검색 | keyword search | 글자 검색, 어휘 검색, BM25(본문) | 2단계에서 들인다. 열네 번째 레슨의 "글자 그대로 맞대기"와 같은 방법이라고 한 번 잇는다 |
| 검색기 | searcher | 검색 엔진, 리트리버 | 벡터 검색 · 키워드 검색을 돌리는 부품(그림의 카드). 둘을 함께 부를 때 |
| 후보 | candidates | | 검색기마다 내놓는 앞의 청크 4개. "후보 4개" |
| 섞어 찾기 | hybrid search | 하이브리드 검색(본문) | 4단계에서 들인다. 레슨 제목의 앞 절 |
| 합치기 · 합친 목록 | merging · merged list(카드 Merge) | 융합, RRF(본문) | 순위로 점수를 더하는 일. RRF는 forBuilders에만 |
| 다시 줄 세우다 · 다시 줄 세운 목록 | rerank · reranked list | 재정렬, 재순위하다 | 하는 일의 이름. 동사는 늘 "다시 줄 세우다" |
| 재순위 모델 | reranker | 재순위기, 리랭커 | 하는 쪽(부품)의 이름. "재순위"는 이 이름에만 쓴다. 답을 쓰는 모델 · 임베딩 모델과 늘 구별 |
| 점수 | score | | 키워드 검색의 점수(소수 한 자리) · 재순위 모델의 점수(0 ~ 1, 소수 두 자리). 벡터 검색은 늘 "거리"(7.22) |
| 켜 둔 부품 · 꺼 둔 부품 | parts on · parts that are off | 끈 | 만져 보기 이름. 꺼 둔 부품은 회색(`state:'dead'`) |
| 앞 n개 | top n | 상위 n개 | "앞 3개를 가져와요", "앞 5개만 다시 줄 세워요" |
| 번호 질문 · 겨울 신발 질문 | the number question · the winter question | 이야기 질문 | 두 평가 질문의 화면 이름 |
| 평가 세트의 두 질문 평균 | average over the two questions in the eval set | | 8 · 9단계의 찾은 비율 · 가져온 양. 나올 때마다 평균이라고 밝힌다 |
| 역색인 | inverted index | | forBuilders(2단계)에만. 7.20 · 7.22의 "색인은 근사 검색의 구조에만"에 이 예외를 적는다 |
| 크로스 인코더 · 바이 인코더 | cross-encoder · bi-encoder | | forBuilders(7단계)에만 |
| 열네 번째 · 열아홉 번째 레슨 · 지난 레슨 | the fourteenth · nineteenth lesson · the last lesson | N강, lesson N | 7.21과 같다 |

- 20강에서 이어 쓰는 말: 청크 · 임베딩 · 임베딩 모델 · 질문 점 · 거리 · 재다 · 가져오다 · 가져올 개수(본문에 소문자 k 없음) · 가져온 양 · 찾은 비율 · 검색 시간(지연 · 레이턴시 없음) · 평가 세트 · 필요한 청크.
- "벡터"는 이름 "벡터 검색"과 꼬리표 · 조작 값 "벡터"에만(20강 규칙을 넓힌다 — 꼬리표 · 조작 값은 "벡터 검색"의 줄임).
- 로마자: 본문 · 콜아웃은 허용 목록(RAG · MCP · JSON · API · p95 …)만, 이 레슨은 본문에 로마자가 없다. BM25 · RRF · `top_n` · inverted index · cross-encoder는 forBuilders에만.
- recall@k는 쓰지 않는다(찾은 비율과 섞이지 않게).

## 8. lib — `src/course/lib/hybrid.ts`

```ts
// 20강의 vectors.ts에서: QUESTIONS · searchRegions · rankOf · distanceOf · distText · barP · VECTOR_EVAL · recallOf · fetchedTokens · searchMs · STORE · US_PER_CHUNK · NAMED

export type QId = keyof typeof QUESTIONS            // 'wide' | 'number'
export type TermId = 'n30412' | 'wide' | 'winter' | 'shoes'
export type Searcher = 'vector' | 'keyword'

export const POOL = 4
export const FETCH = 3
export const PROBES = 2
export const RRF_OFFSET = 60
export const RERANK_TOP = 5
export const KEYWORD_ENTRIES = 40_000
export const RERANK_MS_PER = 20

export const TERMS: Record<TermId, Text>
export const QUESTION_TERMS: Record<QId, TermId[]>
export const CHUNK_TERMS: Record<string, TermId[]>        // 이름 있는 13개(G · I는 빈 배열)
export const TERM_WEIGHT: Record<string, Partial<Record<TermId, number>>>   // 3절 표, 청크에 매인 무게(질문과 상관없음)
export const keywordScore = ({ q, id }: { q: QId; id: string }): number    // 질문 낱말의 무게 합
export const RERANK_SCORE: Record<QId, Record<string, number>>    // 3절 표

export const vectorRanking = ({ q }: { q: QId }): string[]        // searchRegions(k 넉넉히, probes 2)의 id
export const keywordRanking = ({ q }: { q: QId }): string[]       // 점수 내림차순
export const candidatesOf = ({ q, searcher }: { q: QId; searcher: Searcher }): string[]  // 앞 POOL개

export type MergedRow = { id: string; score: number; ranks: Partial<Record<Searcher, number>> }
export const mergeLists = ({ lists }: { lists: Partial<Record<Searcher, string[]>> }): MergedRow[]
  // RRF, 내림차순. 목록이 하나면 그 차례 그대로(점수도 같은 식)
export const rerankTop = ({ q, ids, top }: { q: QId; ids: string[]; top: number }): string[]
  // 앞 top개만 RERANK_SCORE로 다시 줄 세우고 나머지는 그대로

export type Parts = { vector: boolean; keyword: boolean; rerank: boolean }
export const COMBOS = ['vector', 'keyword', 'both', 'all'] as const
export type Combo = (typeof COMBOS)[number]
export const partsOf = (c: Combo): Parts

export const VECTOR_MS  // = searchMs({ chunks: STORE.big, probes: PROBES }) → 250(.016)
export const KEYWORD_MS // = KEYWORD_ENTRIES * US_PER_CHUNK / 1000 → 40
export const searchTimeOf = ({ parts, reranked }: { parts: Parts; reranked: number }): number
  // max(켠 검색기) + 0 + reranked × RERANK_MS_PER. 화면 글자는 20강 msText

export type Run = {
  candidates: Partial<Record<Searcher, string[]>>
  merged: MergedRow[]
  final: string[]                   // 다시 줄 세운 뒤(끄면 merged 차례)
  was: Record<string, number>       // final의 id → merged 순위(1부터)
  fetched: string[]                 // 앞 FETCH개
  recall: number
  tokens: number
  ms: number
}
export const runPipeline = ({ q, parts, top = RERANK_TOP }: { q: QId; parts: Parts; top?: number }): Run
export const evalOf = ({ parts, top }: { parts: Parts; top?: number }): { byQ: Record<QId, Run>; recall: number; tokens: number; ms: number }
  // recall · tokens는 두 질문의 평균, ms는 같은 값(질문과 상관없음 — 테스트)
```

- 숫자 글자: 거리는 `distText`, 키워드 점수 `toFixed(1)`, 재순위 점수 `toFixed(2)`, 시간 `msText`, 비율은 20강의 `pct`.
- 레슨은 `LESSON_21`(lib 값 묶음)을 내보내고 레슨 테스트가 lib와 견준다(20강 `LESSON_20`과 같은 꼴).

## 9. 배치 위험과 엔진 일

### 배치 위험

1. **좁은 배치의 카드 다섯.** 8.2 예산의 "섞어 찾기(고침)"은 검색기 카드 하나 + 재순위기 + 모델 + 목록으로 294 · 326 · 356에서 0.64 · 0.72 · 0.64였다. 이 설계는 검색기 카드가 둘이고 합치기 카드가 더해져 물체가 다섯이다. 0.5 아래로 내려가면 차례대로: (가) 카드 자리를 좁혀 두 줄(검색기 둘이 위 줄, 합치기 · 재순위 · 모델이 아래 줄)로, (나) 목록 `maxRows` 좁음 4, (다) 합치기 카드를 빼고 검색기 선이 재순위 모델(4 ~ 6단계는 모델)로 바로 가게 — 합치기는 목록 제목 "합친 목록"이 맡는다(12절 7). `only`로 좁은 배치에서만 빼면 선이 배치마다 달라야 해서(선에 `only`가 없다) 쓰지 않는다.
2. **목록 줄 폭(넓은 배치 600 · 654).** 합친 줄은 번호 20 + `mark` 22 + 이름("발볼 넓은 샌들" / "Wide dress shoes") + 꼬리표 둘(알약 [벡터][키워드] / [Vector][Keyword]) + 값 "1위 · 3위" / "#1 · #3". 7 · 8단계는 이름 앞 "↑3" 칸까지 더한다. 그래서 5 ~ 8단계는 `bars:false`. 그래도 넘치면 영어 꼬리표를 넓은 배치에서도 `short`(Vec · Key)로 — 엔진은 넓은 배치에서 `short`를 쓰지 않으므로 꼬리표 `text` 자체를 짧게 둔다(12절 10).
3. **좁은 배치 320 · 294의 목록.** 이름 + 꼬리표 + 값이 한 줄에 서지 못하면 엔진이 모든 줄을 두 층(42)으로 내린다 — 5줄 + "외 1" + 금이면 높이 약 250. 모델 이름 알약과 겹치면 `maxRows` 좁음 4.
4. **이름 알약 겹침.** "재순위 모델"과 "모델"이 가까이 서면 알약이 이웃 카드 몸을 덮는다. 재순위 카드와 모델 사이를 넓은 배치 190 이상 벌린다(초안 (130, −10) → (320, 150)).
5. **답 말풍선(넓은 배치, 모델 오른쪽)과 목록(오른쪽 위).** 둘이 오른쪽에 함께 선다. 겹치면 목록을 [0.2, 0.3](왼쪽 위)으로 옮기고 범례를 아래로 — 20강처럼.
6. **9단계 선이 꺼 둔 카드로 들어가는 것.** 합치기 · 재순위를 끈 값에서도 선이 그 카드에 닿는다(뜻: 그대로 넘김). 배치 시험의 "선이 자기 양 끝이 아닌 물건의 바닥을 지나지 않는다"는 지킨다(선 끝이 그 카드다).
7. **흐름 묶음.** 7단계 후보 ×6(toRerank)은 패킷 상한 안. 9단계 "벡터"만이면 키워드 묶음이 없어 `after: ['vec', 'kw']`가 풀리지 않는다 — 켠 묶음만 `after`에 넣는다(테스트: 모든 조작 값에서 burst가 count개를 다 낸다, design.md 8절의 흐름 시험).

### 엔진 일(이번 설계에서는 바꾸지 않는다)

| # | 빈 곳 | 이 설계의 처리 | 엔진을 고친다면 |
|---|---|---|---|
| 1 | **한 단계에 조작이 하나뿐**(`Step.control`). 검색기 · 재순위 모델을 따로 켜는 토글 셋은 그릴 수 없다 | `choice` 하나에 조합 넷(12절 2) | `Control`에 `type: 'toggles'`(여러 칸, 값은 `Record<string, boolean>`)와 `ControlValue` 넓히기, `StageFrame`의 `fieldset` · 알림 — 크기 M, 지금 다른 레슨에 쓸 곳 없음 |
| 2 | 한 목록에 금이 하나(`cutAfter`) — "앞 5개 다시 줄 세움"과 "앞 3개 가져옴"을 한 목록에 함께 그릴 수 없다 | 8단계 표 · 본문이 말한다 | `cuts?: { after; label }[]` — 크기 S |
| 3 | 목록 둘을 한 장면에(검색기마다) — 견본에 없다(10.3) | 4단계는 목록 없이, 5단계부터 합친 목록 하나 + 꼬리표 | 없음 |
| 4 | "꺼 둔 부품"의 꼴이 따로 없다 | `state:'dead'`(회색) | 필요 없음 |
| 5 | 넓은 배치의 꼬리표는 늘 `text`(`short`는 좁은 배치만) | 영어 꼬리표 `text`를 짧게 둘 수 있다(위험 2) | 필요 없음 |
| 6 | 옮겨 가는 줄 수 검사 없음(10.3) — 7단계는 넷 | 받아들임(12절 8) | 없음 |

## 10. 테스트(구현 차례에 먼저 쓴다)

### `src/course/lib/hybrid.test.ts`

1. 벡터 후보: 번호 N1 · N2 · N3 · J(D 없음, `rankOf` D = 5), 겨울 신발 A · C · D · B — 20강 `searchRegions({ probes: 2 })`와 같다.
2. 키워드 차례: 번호 D · A · N1 · N2 · N3 · J · F, 겨울 신발 B · E · C · H · A · N1 · N2 · N3 · J · F · D. 키워드 후보 앞 4개.
3. 키워드 점수의 설명: 점수 > 0 ⇔ `CHUNK_TERMS`와 `QUESTION_TERMS`가 겹침. 점수 = 질문 낱말마다 `TERM_WEIGHT`의 합(질문과 상관없는 무게). 30412를 가진 청크는 D 하나. 무게의 범위가 30412 > 겨울 > 발볼 넓- > 신발로 겹치지 않음. A · D에는 `winter` · `shoes`가 없다.
4. 합치기: RRF 값(× 1,000, 소수 셋째) 3절 표와 같음, 차례 번호 N1 · N2 · D · A · N3 · J, 겨울 신발 B · C · A · E · D · H, `ranks` 글자의 원천.
5. 동점 없음: 두 질문 × 조합 여섯(만져 보기 넷 + 벡터 · 키워드 + 다시 줄 세움) 모든 합친 목록과 다시 줄 세운 목록이 엄격한 내림차순.
6. 목록이 하나면 합치기는 그 차례 그대로.
7. 다시 줄 세우기: 앞 `top`개만 바뀌고 나머지 그대로, 점수는 0 ~ 1 · 서로 다름, 두 질문 모두 필요한 청크가 다른 후보보다 높다, 모든 조합의 후보에 점수가 있다(빠진 키 없음).
8. `was`: 겨울 신발 A 3 · D 5 · C 2 · E 4 · B 1 · H 6, 번호 D 3 · N1 1 · N2 2 · A 4 · N3 5 · J 6. 옮긴 줄 수 겨울 신발 4 · 번호 3.
9. 조합 넷의 결과: 가져온 3개 · 질문별 비율 · 평균 50 · 50 · 75 · 100% · 평균 토큰 380 · 405 · 405 · 380 · 시간 250 · 40 · 250 · 350.
10. 재순위 모델은 후보 밖을 올리지 못한다: 벡터 + 다시 줄 세움 번호 0% · 평균 50%, 키워드 + 다시 줄 세움 겨울 신발 0% · 평균 50%.
11. 다시 줄 세울 후보 3 · 5 · 6: 시간 310 · 350 · 370, 평균 비율 75 · 100 · 100%.
12. 시간: `VECTOR_MS`가 20강 `searchMs`와 같고 `msText` 250, `KEYWORD_MS` 40, 동시에면 max, 합치기 0, 다시 줄 세우기 후보 × 20.
13. 토큰: 20강 `fetchedTokens`와 같다(380 · 430).
14. 평가 세트는 20강 `VECTOR_EVAL` 그대로(번호 D, 겨울 신발 A · D).
15. 후보 수 `POOL`을 5로 두면 벡터 + 다시 줄 세움이 번호 질문을 찾는다 — 4로 둔 까닭을 지키는 시험(설계 2절).

### `src/course/lessons/hybrid-rerank.test.ts`

20강 테스트의 꼴을 따른다.

- 숫자와 장면: 단계 꼬리표(1 problem · 2 technique · 3 problem · 4 setup · 5 technique · 6 problem · 7 solution · 8 tradeoff · 9 insight · 10 recap), 목표 단계 2 · 3 · 5 · 7 · 8, `LESSON_21`이 lib와 같다, 칩 값 · tone(4절 표), 9단계 조작 값 넷의 칩 · tone · 패널 세 줄 · 꺼 둔 카드 `state` · 선(켠 검색기만) · 흐름 `after` · 알림, 물체가 나오는 단계(5절 표), 목록(제목 · 줄 · 값 글자 · 꼬리표 · `numbered` · `cutAfter` · `mark` · `was` · `bars` · id 규칙 — 6 → 7단계만 id가 겹치고 1 → 2 · 7 → 8은 겹치지 않음), 8 · 9단계 표, 10단계 정산표 값.
- 글: 1단계 "5위" · "1.7"이 20강 lib와 같다, 2단계 "열네 번째 레슨의 글자 그대로 맞대기", 3단계 "5위 · 11위", 4단계 250 · 40(차례로면 더 드는 시간), 5단계 "벡터 1위 · 키워드 3위", 6단계 50%, 7단계 "3위에서 1위" · "5위에서 2위" · 120 · 370, 8 · 9단계 "평균", 영어 본문의 수도 lib에서, 10단계 다음 레슨(`nextReadyLessonMeta`).
- 낱말: "N강" · "lesson N" 없음, 서수(열네 번째 · 열아홉 번째 · 지난 레슨), 대조 · 수사 의문 없음(20강 정규식), 의인화 · 쓰지 않는 말 없음, 한 개념 한 이름(재순위는 "재순위 모델"에만 · "지연" · "레이턴시" · "상위" · "하이브리드" · "RRF" · "BM25"가 본문에 없음 · 본문에 소문자 k 없음 · "벡터"는 "벡터 검색" · 꼬리표 · 조작 값에만), 조사(20강 정규식, 30412 · p95 · "0 ~ 1" 예외), 로마자(`koLatinLeft`), 돈 없음(`moneyProblems`), 회사 · 모델 이름 없음(`realNames`), forBuilders는 모든 단계에.
- 배치: 모든 단계 · 조작 값 × 배치 폭 10 × 두 언어에서 맞춤 k ≥ 0.5와 겹침 0(배치 해시 `hybrid-rerank.txt` 새로).

### 바뀌는 다른 테스트

`vector-search.test.ts`(9 · 10단계 콜아웃과 다음 레슨), `lessons.test.ts`(vector-search · builder → hybrid-rerank, hybrid-rerank → tool-use 세 길, 표 카드 허용 목록에 hybrid-rerank 둘), `modules.test.ts`(지금 목록), `App.test.tsx`(20강 끝 버튼 길별, 21강 끝, 첫 화면 준비 중 20 → 19 · "섞어 찾고 다시 줄 세우기" 링크).

## 11. 다른 레슨 · 문서에 미치는 것(구현 차례에)

| 곳 | 전 | 후 |
|---|---|---|
| `modules.ts` | hybrid-rerank 준비 중 | `ready: true, steps: 10` |
| `lessons/index.ts` | 없음 | `hybrid-rerank` 더함 |
| 20강 9단계 콜아웃 | `열네 번째 레슨의 글자 그대로 맞대기와 섞어 찾는 방법은 04의 "섞어 찾고 다시 줄 세우기" 레슨에서 다뤄요(준비 중).` | `열네 번째 레슨의 글자 그대로 맞대기와 섞어 찾는 방법은 만드는 사람 길의 다음 레슨 "섞어 찾고 다시 줄 세우기"에서 다뤄요.` / `Mixing in the exact-text match from the fourteenth lesson is covered in the next lesson on the Builders path, "Hybrid search and reranking."` — 제목은 `nextReadyLessonMeta({ id: 'vector-search', track: 'builder' })`(19강 2 · 9단계와 같은 꼴, `HYBRID` 상수를 바꾼다) |
| 20강 10단계 콜아웃 | `04의 다른 레슨은 아직 준비 중이에요. 다음 레슨은 05 …의 "도구 쓰기"예요.` | `만드는 사람 길의 다음 레슨은 같은 04의 "섞어 찾고 다시 줄 세우기" 레슨이에요.` / `On the Builders path, the next lesson is "Hybrid search and reranking" in 04.` (19강 10단계와 같은 꼴) |
| 20강 8단계 forBuilders | "많이 가져온 뒤 다시 줄 세워 몇 개만 넣는 방법도 있어요." | 그대로(1 ~ 8단계에 "다음 레슨"을 두지 않는 19강 규칙과 맞춘다 — 12절 11) |
| 20강 다음 버튼 | 모든 길 "다음: 도구 쓰기" | 만드는 사람 "다음: 섞어 찾고 다시 줄 세우기" `#/hybrid-rerank/1`, 누구나 · 길 없음 "다음: 도구 쓰기" |
| 21강 다음 버튼 | — | 모든 길 "다음: 도구 쓰기" |
| `docs/writing.md` | 7.22까지 | 7.22의 다음 레슨 문단, 새 7.23(7절 표), 7.20 · 7.22 "색인"에 역색인 예외 |
| `docs/design.md` | 7-20까지 | 7-20 다음 레슨 줄, 새 7-21 |
| `docs/builder-engine.md` 2절 | 섞어 찾기 스케치(구현 전) | 구현한 장면(카드 다섯 · 목록 하나 · 조작 `choice` 넷 · 칩 셋), 10.3 "목록 셋" 줄 닫음 |
| `docs/lessons/20-vector-search.md` | 9절 표 | 다음 레슨 안내 줄 |

## 12. 열린 질문(권고와 함께)

| # | 질문 | 권고 |
|---|---|---|
| 1 | 칩: 조사 문서의 "상위 5개 적중 · 지연" 대신 20강의 **가져온 양 · 검색 시간 · 찾은 비율**을 쓸까 | **쓴다.** "지연"은 7.22가 막은 말(검색 시간)이고, "상위 n개 적중"은 가져온 3개 안의 필요한 청크 몫이라 찾은 비율과 같은 개념이다 — 이름이 둘이 된다. 가져온 양은 다시 줄 세우기의 이득(430 → 380, 더 가져오지 않고 맞힌다)을 보여서 남긴다 |
| 2 | 조작: 토글 셋(엔진 일) 대신 `choice` 하나에 조합 넷(벡터 · 키워드 · 벡터 + 키워드 · 셋 다)으로 할까 | **넷으로.** 엔진에 여러 토글이 없고(9절 1), 여섯 조합은 좁은 화면에 버튼이 넘친다. 빠진 두 조합(벡터 + 다시 줄 세움 · 키워드 + 다시 줄 세움)의 결과는 7단계 forBuilders와 lib 테스트가 맡는다. 처음 값은 "셋 다"(8단계에서 이어지게) |
| 3 | 검색기마다 후보 4개 | **4.** 5면 D(벡터 5위)가 벡터 후보에 들어 "벡터 + 다시 줄 세움"만으로 번호 질문이 풀린다(lib 테스트 15). 4단계 forBuilders가 실제는 20 ~ 100개라고 말한다 |
| 4 | 다시 줄 세울 후보: 7단계는 모두(6개, 370), 8단계에서 앞 5개(350)로 고르기 | **그렇게.** 조사 문서 · 엔진 스케치의 "상위 5개만 다시 줄 세움"을 8단계 맞바꿈으로 보인다. 7단계부터 5로 하면 8단계가 할 일이 없다 |
| 5 | 이름: 하는 일 "다시 줄 세우기", 하는 쪽 "재순위 모델"(reranker) | **그렇게.** "임베딩 모델"과 짝이 맞고, 엔진 견본의 "재순위기"보다 모델이라는 것이 드러난다. "재순위"는 부품 이름에만(테스트) |
| 6 | 꺼 둔 부품: `state:'dead'`(회색) vs `ghost`(점선) | **dead.** ghost는 1 · 2강에서 "아직 나오지 않은 자리"의 뜻으로 쓴다 |
| 7 | 합치기를 카드로 둘까 | **둔다**(조사 문서 그림 "두 검색기 → 합침 → 재순위기"). 좁은 배치 맞춤이 0.5 아래면 카드를 빼고 목록 제목이 맡는다(9절 위험 1 다) |
| 8 | 7단계에서 옮겨 가는 줄이 넷(A ↑2 · D ↑3 · C ↓1 · B ↓4) — 엔진 권고는 셋까지 | **넷을 받아들인다.** 셋으로 줄이려면 재순위 점수에서 털 안감 부츠(발볼 보통)를 패딩 슬립온(발볼 넓음)보다 높여야 해서 견본이 틀린 판단을 보인다. 화살 글자가 단계 끝까지 남아 움직임을 놓쳐도 읽힌다 |
| 9 | 9단계 칩을 평가 세트 평균으로 둘까(번호 질문만이면 "키워드만"이 100%로 셋 다와 같아 보인다) | **평균으로.** 본문 · 패널이 "두 질문 평균"을 밝히고 패널이 두 질문을 나눠 보인다. 20강 4단계 forBuilders의 "평균"과 잇는다 |
| 10 | 키워드 · 재순위 점수를 BM25 식으로 계산할까, 견본 표로 둘까 | **견본 표**(20강의 점 자리처럼). 계산식으로 맞추면 동점이 생기고 낱말 빈도 표가 하나 더 는다. 대신 "설명할 수 있는 순서"를 테스트가 지킨다(10절 lib 3 · 7) |
| 11 | 20강 8단계 forBuilders에 다음 레슨 안내를 더할까 | **더하지 않는다.** 19강이 1 ~ 8단계에 "다음 레슨"을 두지 않은 규칙(7.21)과 맞춘다. 9 · 10단계 콜아웃만 바꾼다 |
| 12 | 키워드 검색 시간 40밀리초를 질문마다 다르게(낱말 목록의 길이) 둘까 | **하나로.** 본문이 "질문 낱말이 든 청크 4만 개쯤"으로 한 번 말하고, 질문마다 다르다는 것은 2단계 forBuilders가 말한다 |
| 13 | 영어 꼬리표: 넓은 배치에서도 "Vec" · "Key"로 줄일까 | **먼저 "Vector" · "Keyword"로 재 보고**, 600에서 넘치면 줄인다(9절 위험 2) |
| 14 | 4단계에 목록을 둘까(검색기마다 후보 4개 둘) | **두지 않는다.** 한 장면에 목록 둘은 견본에 없고(엔진 10.3) 좁은 배치 맞춤을 깬다. 5단계 합친 줄의 꼬리표 · "1위 · 3위"가 두 후보 목록을 함께 보인다 |

## 13. 2차 검토 반영과 구현에서 정한 것(2026-12-16)

### 13-1. 결정

12절의 권고 14개를 모두 그대로 받았다. 조작은 `choice` 하나(벡터 검색 · 키워드 검색 · 벡터 + 키워드 · 셋 다, 처음 값 셋 다), 후보는 검색기마다 4개, 7단계는 6개 모두 · 8단계 표는 3 · 5 · 6 · 9단계 조작은 앞 5개를 다시 줄 세운다. 20강 9 · 10단계 콜아웃은 11절대로 이 레슨을 가리킨다.

### 13-2. 검토에서 고친 것

| # | 고친 것 | 어디 |
|---|---|---|
| 반드시 1 | 키워드 점수 = 질문 낱말마다 청크에 매인 무게(`TERM_WEIGHT`)의 합. 무게는 질문과 상관없다. 겨울 신발 질문의 후보 B · E · C · H와 합친 목록 차례는 그대로이고, 3단계의 밀린 순위가 A 5위 · D 11위로 바뀌었다 | 3절 표, lib 테스트 "질문과 상관없는 무게의 합" |
| 반드시 2 | 본문에 "벡터"만 홀로 쓰지 않는다. "벡터 검색 1위", "벡터 검색만 켜면"처럼 쓴다. 홀로 쓰는 "벡터"는 꼬리표 · 조작 값 · 표 머리("벡터" · "벡터 + 키워드")에만 둔다 | 레슨 테스트가 본문 · 콜아웃 · forBuilders를 본다 |
| 반드시 3 | 4단계 forBuilders에 한 문장: 청크 200만 개의 장터에는 발볼 이야기 청크가 수천 개라 패딩 슬립온은 앞 100개에도 들기 어렵고, 지도 점이 47개뿐인 이 견본에서 5위다 | 4단계 forBuilders, 테스트 |
| 4 | 4단계 흐름은 합치기 카드에서 멈춘다(모델로 가는 청크 없음), 칩은 모두 "—" | 4단계 |
| 5 | 3단계 검색 시간 칩 tone good(40, 2단계와 같다) | 4절 표 |
| 6 · 7 | 8단계 그림은 겨울 신발 질문을 앞 3개만 다시 줄 세운 목록(A · C · B, D는 후보 밖 "—"), 칩은 두 질문 평균(405 · 310 · 75%)이고 본문이 그렇다고 말한다 | 4 · 5절 표 |
| 8 | "번호 질문"은 1단계, "겨울 신발 질문"은 3단계에서 "…이라고 부를게요"로 들인다. 9단계 패널 줄 · 목록 제목 앞(13-3)도 같은 이름 | 글 |
| 9 | 합치기의 값을 "점수"라 부르지 않는다 — "순위가 높을수록 많이 받고, 두 목록에서 받은 몫을 더해요". "점수"는 키워드 점수 · 재순위 점수에만 | writing.md 7.23, 테스트("몫"이 있고 "합친 점수"가 없다) |
| 10 | 합친 줄의 꼬리표가 순위를 품는다("벡터 4" · "키워드 1", 좁게 "벡4" · "키1", 영어 "Vector 4" · "V4"). 값 칸은 순위 대신 든 목록 수 "×2" · "×1" | 5절 목록 표 |
| 11 · 12 | 영어에서 처리 단계를 "step"으로 부르지 않는다("at the merge card"). 8단계 영어 2를 "Averaged over the two questions …, reranking only the top 3 gives 75% recall."로 | 테스트(검색 · 합치기 · 재순위 낱말 뒤의 step) |
| 13 | 2단계 "열네 번째 레슨의 글자 그대로 맞대기처럼 글자를 맞대요" | 글 |
| 14 | 9단계 "합치기는 검색기를 둘 다 켰을 때 켜져요" | 글 |
| 15 · 16 | 6단계 한 문장 문단을 앞 문단에 합침, 7단계 되풀이("5위" · "함께 읽") 덜어 냄 | 글 |
| 17 | 9단계 `toRerank` 묶음 수: 벡터만 4 · 키워드만 4 · 벡터 + 키워드 6(다시 줄 세우지 않고 그대로 넘김) · 셋 다 5. 켠 검색기의 묶음만 넣는다 | `comboFlowCounts`, 테스트 |
| 18 | 8 · 9단계의 가져온 양 칩은 두 질문 평균(405)이다 — 7.21의 "실제 합" 정의의 예외 | writing.md 7.23 |
| 19 | 2단계 forBuilders에 "상품 · 번호처럼 거의 모든 글에 나오는 낱말은 점수가 0에 가깝다(불용어)" 한 줄 | 글 |
| 20 | 꺼 둔 카드(`state:'dead'`)의 이름 알약 · 아이콘 대비 시험 | `src/styles/contrast.test.ts` |

### 13-3. 배치(구현에서 정함)

맞춤을 지키느라 1차 초안의 장면에서 바꾼 것. 엔진은 고치지 않았다.

- **질문 말풍선을 뺐다.** 넓은 배치 600 · 654에서 질문 말풍선 + 답 말풍선 + 카드 다섯 + 목록이 함께 서는 자리가 없었다(모든 자리에서 맞춤 0.5 미달). 대신 **목록 제목 앞에 질문 이름**을 둔다 — "번호 질문 · 벡터 검색" · "번호 질문 · 키워드 검색" · "겨울 신발 질문 · 키워드 검색" · "번호 질문 · 합친 목록" · "겨울 신발 질문 · 합친 목록" · "겨울 신발 질문 · 다시 줄 세운 목록" · "겨울 신발 질문 · 앞 3개만 다시 줄 세움"(영어 "Number question · vector search" 꼴). 목록은 좁은 배치에도 있어 두 배치 모두에서 보인다. 제목이 길어져 처음의 "· 가까운 순서" · "· 점수 순"은 뺐다(값의 뜻은 본문이 말한다). 목록이 없는 4단계는 본문이 질문을 밝힌다. 질문 글 자체는 본문의 굵은 따옴표가 맡는다.
- **선 이름 대신 목록 제목인 까닭**: 처음에는 `ask` 선에 질문 이름을 달았는데, 브라우저에서 보니 넓은 배치 어느 크기에서도 그려지지 않았다. 질문 선과 답 선(`write`)이 휴대폰 · 모델 사이에 나란히 지나 이름이 들 자리가 없고, 엔진은 자리가 없으면 이름을 조용히 뺀다(`labelSnug`로도 같다). 휴대폰 이름 알약("고객 · 번호 질문")은 알약이 넓어져 질문 선 · 벡터 검색 카드를 덮었다. 테스트가 `ask`에 이름이 없음을 지킨다.
- **넓은 배치 — 두 줄.** 아래 줄: 휴대폰(−520, 80) → 벡터 검색(−200, 200) · 키워드 검색(200, −200) → 합치기(0, 0). 위 줄: 모델(−360, −160) ← 재순위 모델(−120, −320). 목록 · 패널 · 범례는 왼쪽 위 [0.2, 0.15] · [0.2, 0.3], 답 말풍선은 오른쪽 위 [9.9, 0.15], 폭 200.
- **선(넓은 배치)**: 화살촉은 늘 받는 카드의 앞면(아래 · 오른쪽)에 닿고, 이름 알약 아래로 비스듬히 지나지 않게 면 가운데로 곧게 들어간다. `toRerank`는 합치기의 왼쪽 면에서 꺾임 (−80, 0)을 거쳐 재순위 모델의 아래 면 0.6으로, `rerankOut`은 재순위 모델 아래 면 0.1에서 모델 오른쪽 면으로(두 선의 끝점이 닿지 않게). `vecDirect`(1단계)는 벡터 검색의 오른쪽 면에서 나가 앞으로 돌아(꺾임 (−60, 200) · (−60, −160)) 모델의 오른쪽 면 가운데로 −x 축을 따라 들어간다 — 처음의 모델 아래 면 0.85는 선이 모델 이름표에서 4px로 붙어 패킷이 이름표 모서리를 지났다(13-4). 지금은 이름표에서 16.8 ~ 26px로 질문 선과 같은 거리다.
- **좁은 배치 — 모델 · 휴대폰 · 말풍선 없음**(`only: 'wide'`, 20강과 같다). 합치기(0, 0)가 가운데, 키워드 검색(0, 320)은 앞(+y)에서 곧게, 벡터 검색(−220, 20)은 왼쪽 뒤에서 다리 선(`over` 18, 지붕 모서리 0.95 · 0.1에서 떠남 — 떠나는 쪽 모서리가 아니면 선이 자기 카드 옆면을 가로지른다), 재순위 모델(−290, 0)은 −x로 곧게.
- **좁은 배치에서 단계마다 뺀 카드**: 7 · 8 · 10단계는 검색기 둘을 빼고 합치기 → 재순위 모델만, 9단계는 재순위 모델을 뺀다(검색기를 켜고 끄는 단계라 검색기가 남는다). 좁은 무대 294에서 카드 넷과 선을 함께 세울 자리가 없었다 — 벡터 검색과 재순위 모델은 좁은 배치에서 같은 자리를 쓰고 한 단계에 함께 나오지 않는다. 좁은 화면에서 덜 보이는 것은 본문 · 목록 · 패널이 맡는다(builder-engine 12절 3의 판단과 같다).
- **다시 줄 세운 목록의 꼬리표를 뗐다**(7 · 8단계). 꼬리표 둘 + `was` 화살 + 값이 600에서 한 줄에 서지 못했다. 어느 검색기에서 왔는지는 5 · 6단계의 합친 목록이 보인다.
- 맞춤(k): 넓은 950 0.62 · 822 0.52 · 662 · 654 · 600 0.50, 좁은 584 · 398 · 356 · 326 0.62 · 294 0.54. 배치 해시 `src/test/__layout__/hybrid-rerank.txt`.

### 13-4. 3차 검토(구현 검토) 반영

| # | 고친 것 |
|---|---|
| 1 | 9단계 패널에 넷째 줄 "재순위 모델 · 켜짐 / 꺼짐"("Reranker · on / off"). 좁은 배치에는 재순위 모델 카드가 없어 "벡터 + 키워드"와 "셋 다"가 같아 보였다. 테스트가 모든 값에서 넷째 줄과, 패널이 두 배치 모두에 있음을 본다 |
| 2 | `hybrid-rerank.ts`의 "자리" 주석을 13-3과 맞춤 |
| 3 | 9단계 표 머리 "번호 질문(찾은 비율)" · "겨울 신발 질문(찾은 비율)" / "Number question (recall)" · "Winter question (recall)" |
| 4 | 7단계 "네 칸 내려갔어요"를 합친 순위(1)와 다시 줄 세운 순위(5)의 차로 테스트 |
| 5 | 7단계 첫 문단 끝 "벡터 검색에서는 임베딩 모델이 질문과 청크를 따로 읽어 임베딩으로 바꿨어요." |
| 6 | lib 주석: "신발"은 신발 글에 흔하지만 상품 · 번호보다는 드묾, 키워드 검색 40밀리초는 두 질문에 같은 견본 |
| 7 | 1단계 `vecDirect`를 모델 오른쪽 면으로(13-3) |
| 8 | **8단계에는 만져 보기를 두지 않는다.** 그림은 겨울 신발 질문의 앞 3개만 다시 줄 세운 목록에 고정한다 — 맞바꿈의 진 쪽(패딩 슬립온이 후보 밖)이 그림에 남아야 하고, 3 · 5 · 6의 시간 · 찾은 비율은 설명 칸의 표가 나란히 보인다. 조작을 두면 5 · 6에서 그림이 7단계와 같아진다. 만져 보기는 9단계 하나로 둔다 |
| 9 | 조작 이름 "켜 둔 부품" / "Parts on" |
| 10 | p95를 처음 쓰는 곳에 풀이: 이 레슨 8단계 forBuilders "p95(100번 가운데 95번이 이 안에 끝나는 시간)", 20강 1단계 forBuilders "p50 · p95(100번 가운데 50번 · 95번이 이 안에 끝나는 시간)" |
| 11 | 테스트 이름(4단계 forBuilders), lib 테스트: 스노 부츠 · 패딩 슬립온은 겨울 신발 질문과 낱말 하나(발볼 넓-)만 함께 가진다 |
| 12 | 8단계 forBuilders에 "묶어 읽어도 후보가 많을수록 시간은 늘어요. 이 레슨이 후보 하나에 20밀리초로 셈한 까닭이에요." |
| 13 | 1절 목표 5의 "점수" → "몫" |
