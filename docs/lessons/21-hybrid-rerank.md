# 21강: 하이브리드 검색과 재순위화

2026-12-16. `id: hybrid-rerank`, 04 검색과 지식의 세 번째 레슨, **개발자 과정의 세 번째 레슨**, 10단계.

일반 규칙은 `docs/design.md`에 있다. 글은 `docs/writing.md`(7.20절 개발자 레슨의 단어, 7.22절 지난 레슨, 새로 더할 7.23절 이 레슨에서 정한 것)를, 엔진은 `docs/builder-engine.md`(2절 이 레슨의 스케치, N3 순위 막대, 8.2 맞춤 예산, 10절 1b 결정)를 따른다. 7.23절의 초안은 이 문서의 7절에 있다. 이 문서가 그 문서들과 어긋나면 이 레슨에서는 이 문서가 맞다. 20강 설계(`docs/lessons/20-vector-search.md`)의 저장소, 평가 세트, 머리글, 지시, 시간 예시, 모델 자리를 이어 쓰고, 이 문서에는 그와 다른 것만 적는다.

**구현했다(2026-12-16).** 글은 `src/course/lessons/hybrid-rerank.ts`를, 후보, 키워드 가중치, 합치기, 재순위 점수, 재현율, 시간, 토큰은 `src/course/lib/hybrid.ts`를 기준으로 삼는다(테스트를 먼저 쓴다, 10절). 2차 검토와 구현에서 바꾼 것은 **13절**에 모았다. 아래 3 ~ 6절의 표가 13절과 어긋나면 13절이 맞다(3절과 5절의 큰 표는 고쳐 두었다). 이 문서 안의 "N강"은 문서용 이름이고, 화면에는 서수("열네 번째 레슨", "지난 레슨")만 쓴다. 12절의 열린 질문은 2차 검토에서 모두 권고대로 정했다. 아래 수는 모두 시제품 스크립트로 맞췄다. 이 스크립트는 20강의 `vectors.ts`를 그대로 불러 계산한다.

## 1. 푸는 질문

"뜻으로만 찾으면 왜 상품 번호를 놓치나." 조사 문서에는 "주문 번호"로 적혀 있지만, 20강 9단계에서 정한 상품 번호 30412로 잇는다.

20강 9단계에서는 번호 질문 "상품 번호 30412 발볼 넓어요?"에 벡터 검색이 패딩 슬립온(D)을 놓쳤고(5위 · 1.7), 콜아웃에서 이 레슨을 가리켰다. 이 레슨에서 그 실패를 푼다.

이 레슨에서 다루는 것:

1. 번호 질문은 벡터 검색만으로는 찾지 못한다. 20강 9단계 그대로다(1단계).
2. 키워드 검색은 질문의 단어가 글자 그대로 든 청크를 찾는다. 30412는 패딩 슬립온 청크에만 있어서 이 청크를 1위로 찾는다(2단계).
3. 키워드 검색은 뜻을 보지 않는다. 그래서 겨울 신발 질문에서는 "겨울"과 "신발"이 많이 나오는 공지와 다른 신발을 앞에 놓고, 필요한 청크를 놓친다. 두 검색은 서로 다른 것을 놓친다(3단계).
4. 두 검색기를 동시에 돌리면 검색 시간은 긴 쪽(250밀리초) 그대로다(4단계).
5. 두 후보 목록을 순위로 합친다(합치기, RRF). 번호 질문은 가져온 3개에 패딩 슬립온이 든다(5단계).
6. 합치면 두 목록에 모두 든 청크가 앞에 오므로, 겨울 신발 질문에서는 패딩 슬립온이 밀려난다(6단계).
7. 재순위 모델이 질문과 청크를 함께 읽고 후보의 순서를 다시 매긴다. 필요한 청크가 앞으로 오고, 검색 시간은 는다(7단계).
8. 재순위화할 후보를 늘리면 재현율이 오르는 대신 검색 시간도 는다(8단계).
9. 구성 요소를 켜고 끄며 요소마다 하는 일을 본다(9단계, 직접 해 보기).

앞 레슨들과 이어지는 것:

- 20강(지난 레슨): 점, 거리, 구역 2개, 검색 시간 250밀리초, 청크 200만 개, 평가 세트의 두 질문(`VECTOR_EVAL`), 가져올 개수 3, 가져온 양 380토큰, 재현율, 9단계의 번호 질문과 못 찾음 답을 1, 3, 5 ~ 10단계에서 이어 쓴다.
- 14강의 "출처 대조"는 2단계로 이어진다. 키워드 검색도 글자를 비교하는 방식이라고 소개한다. 20강 9단계 콜아웃에서 이미 이 연결을 말했다.
- 19강의 머리글 20토큰, 지시 20토큰, 메타데이터는 가져온 양과 1단계 개발자 노트(`forBuilders`)에서 쓴다.
- 20강 8단계 개발자 노트에 "많이 가져온 뒤 순서를 다시 매겨 앞의 몇 개만 넣는 방법도 있어요"라고 적었다. 7, 8단계가 그 방법이다.

무대의 등장인물: 개발자(본문의 "우리", 그림에는 없다), 고객(휴대폰, 넓은 배치만), 챗봇, 검색기 둘(벡터 검색, 키워드 검색), 합치기, 재순위 모델, 모델.

**번호 질문(이야기의 중심):** "상품 번호 30412 발볼 넓어요?" / "Does product 30412 run wide?" 필요한 청크는 D다.

**겨울 신발 질문(20강에서 고객이 한 질문):** "겨울에 신을 발볼 넓은 신발 있어요?" / "Do you have winter shoes for wide feet?" 필요한 청크는 A와 D다. 화면에서는 "겨울 신발 질문" / "the winter question"으로 부른다(7절).

**답 말풍선(넓은 배치만):**

| 이름 | 글(ko / en) | 단계 |
|---|---|---|
| 못 찾음(20강 그대로) | 말씀하신 상품 번호를 찾지 못했어요. 상담원에게 연결해 드릴게요. / I couldn't find that product number. Let me connect you to an agent. | 1 |
| 못 찾음 · 신발 | 말씀하신 신발을 찾지 못했어요. 상담원에게 연결해 드릴게요. / I couldn't find shoes like that. Let me connect you to an agent. | 3 |
| 번호 답(새) | 상품 번호 30412는 패딩 슬립온이에요. 발볼 넓게 나왔고, 정사이즈로 고르세요. / Product 30412 is the padded slip-ons. They run wide, and true to size is the right pick. | 5 · 8 |
| 빠진 답(20강 그대로) | 스노 부츠가 발볼 넓게 나왔어요. 반 치수 크게 고르세요. / The snow boots run wide. Go half a size up. | 6 |
| 맞는 답(20강 그대로) | 스노 부츠와 패딩 슬립온이 발볼 넓게 나왔어요. … / The snow boots and the padded slip-ons both run wide. … | 7 |

번호 답의 "30412는"은 고정된 글자라서 조사 검사에서 뺀다(20강과 같은 예외). 3단계 "못 찾음 · 신발"은 받은 글(공지, 방한 운동화, 털 안감 부츠)에 발볼 넓은 겨울 신발이 없어서 상담원에게 넘기는 답이다. 없는 신발을 지어내지 않는다(4강).

배우는 것(목표 5개, 괄호는 체크되는 단계):

| 단계 | ko | en |
|---|---|---|
| 2 | 키워드 검색은 질문의 단어가 글자 그대로 든 청크를 찾고, 드문 단어가 든 청크에 점수를 높게 준다는 것을 알아요 | Know that keyword search finds chunks containing the question's words as written, and scores chunks with rare words higher |
| 3 | 벡터 검색과 키워드 검색은 서로 다른 청크를 놓친다는 것을 말할 수 있어요 | Explain that vector search and keyword search miss different chunks |
| 5 | 합치기는 두 목록의 순위로 점수를 매기고 더해서 한 목록을 만든다는 것을 알아요 | Know that merging adds up points from the ranks in two lists to make one list |
| 7 | 재순위 모델은 질문과 청크를 함께 읽고, 받은 후보 안에서 순서를 바꾼다는 것을 알아요 | Know that a reranker reads the question and a chunk together, and reorders only the candidates it gets |
| 8 | 재순위화할 후보를 늘리면 재현율이 오르는 대신 검색 시간도 는다는 것을 말할 수 있어요 | Explain that the number of candidates to rerank trades recall against search time |

## 2. 지킬 사실

- **20강의 수를 그대로 쓴다.** 벡터 검색은 20강의 근사 검색이고 구역은 2개다(`searchRegions({ probes: 2 })`). 검색 시간은 `searchMs({ chunks: 2,000,000, probes: 2 })` = 250밀리초다. 순위와 거리는 지도 점 47개를 기준으로 한다(20강 2절). 번호 질문에서 D는 5위 · 1.7이다(`rankOf`). 가져온 양 = Σ(청크 + 머리글 20) + 지시 20(`fetchedTokens`).
- **후보는 검색기마다 4개다.** 가져올 개수(3)보다 하나 많게 둔다. 5개로 두면 번호 질문의 벡터 후보에 D(5위)가 들어가서 "벡터 검색 + 재순위화"만으로 문제가 풀리고, 키워드 검색이 하는 일이 이 예시에서 드러나지 않는다(12절 3). 실제로는 검색기마다 20 ~ 100개를 받는다는 것은 4단계 개발자 노트에서 말한다.
- **키워드 가중치와 재순위 점수는 예시 데이터다.** 점의 자리처럼 lib에 표로 정해 둔다(3절). 키워드 점수는 **질문 단어마다 그 청크의 가중치를 더한 값**이고, 가중치는 질문과 상관없이 청크마다 정해져 있다. 처음 초안은 같은 청크의 같은 단어에 질문마다 다른 점수를 줘서 2차 검토에서 고쳤다(13-2의 "반드시 1"). 테스트로 확인하는 것은 둘이다. 점수 > 0 ⇔ 질문 단어를 하나 이상 가진 청크. 가중치는 드문 단어일수록 크다(30412 > 겨울 > 발볼 넓- > 신발, 단어끼리 범위가 겹치지 않음). 계산식(BM25)은 개발자 노트에만 쓴다.
- **30412가 든 청크는 그림에서 D 하나다.** 청크가 200만 개인 오픈마켓에서는 같은 상품의 후기 청크에도 번호가 있을 수 있으므로, 본문은 "그림의 청크 가운데"로 범위를 좁힌다.
- **스노 부츠(A)와 패딩 슬립온(D) 청크에는 "겨울"과 "신발"이라는 단어가 없다.** 발볼이 넓다는 말은 적혀 있고, 겨울에 신는다는 내용은 "눈길", "패딩" 같은 다른 단어로 적혀 있다(lib `CHUNK_TERMS`). 20강에서는 A와 D의 청크 글을 보여 주지 않았으므로 20강의 어느 글과도 어긋나지 않는다.
- **합치기는 순위만 쓴다(RRF).** 점수 = Σ 1 / (60 + 목록 안 순위). 같은 점수가 나오지 않게 데이터를 골라서 동점 규칙이 필요 없다. 테스트에서 모든 합친 목록의 점수가 엄격한 내림차순인지 확인한다.
- **재순위 모델은 받은 후보 안에서만 순서를 바꾼다.** 후보 밖의 청크를 올리지 못한다(7단계 콜아웃, lib 테스트: 벡터 + 재순위화는 번호 질문 0%).
- **두 검색기는 동시에 돈다.** 검색 시간 = 켠 검색기 가운데 긴 쪽 + 합치기(0) + 재순위화(후보 수 × 20밀리초).
- **"재현율"은 20강과 같은 정의다.** 1 ~ 7단계는 그 단계 질문의 값이고, 8, 9단계는 평가 세트 두 질문의 평균이라고 본문에서 밝힌다(20강 4단계 개발자 노트 "질문마다 잰 값을 평균"). recall@k는 이 레슨에서 쓰지 않는다.
- **모델은 받은 글만 안다.** 못 찾으면 상담원에게 넘긴다(4강, 20강).
- **돈은 쓰지 않는다.** 20강처럼 시간과 토큰으로 말한다.

## 3. 숫자

모두 `src/course/lib/hybrid.ts`에서 계산한다(테스트를 먼저 쓴다, 10절).

### 상수

| 이름 | 값 | 근거 |
|---|---|---|
| `POOL` | 4 | 검색기마다 받는 후보 수(2절) |
| `FETCH` | 3 | 가져올 개수(20강 처음 값) |
| `PROBES` | 2 | 벡터 검색의 재는 구역 수(20강 7단계) |
| `RRF_OFFSET` | 60 | 합치기 점수 1 / (60 + 순위). 흔히 쓰는 값 |
| `RERANK_TOP` | 5 | 재순위화할 후보 수(8단계에서 고른다) |
| `KEYWORD_ENTRIES` | 40,000 | 질문 단어의 청크 목록에 적힌 청크 수(예시) |
| `RERANK_MS_PER` | 20 | 재순위 모델이 후보 하나를 읽는 시간(밀리초, 예시) |

### 시간(예시)

| 구성 요소 | 식 | 값 |
|---|---|---|
| 벡터 검색 | `searchMs({ chunks: STORE.big, probes: 2 })`(20강) | 250밀리초 |
| 키워드 검색 | `KEYWORD_ENTRIES × US_PER_CHUNK ÷ 1000`(20강의 1마이크로초) | 40밀리초 |
| 둘을 동시에 | max(250, 40) | 250밀리초(하나씩 차례로 돌리면 290, 4단계 본문) |
| 합치기 | 줄 6개의 순위를 더함 | 0밀리초 |
| 재순위화 | 후보 수 × 20 | 3개 60 · 5개 100 · 6개 120 |

| 조합 | 검색 시간 |
|---|---|
| 벡터만 | 250 |
| 키워드만 | 40 |
| 벡터 + 키워드 | 250 |
| 셋 다(앞 5개 재순위화) | 350 |
| 셋 다(앞 6개 = 모두, 7단계) | 370 |
| 셋 다(앞 3개, 8단계 표) | 310 |

### 키워드 검색

단어(`TermId`, 화면 이름 ko / en)는 넷이다: `n30412` "30412", `wide` "발볼 넓-" / "wide", `winter` "겨울" / "winter", `shoes` "신발" / "shoes". 번호 질문에는 `n30412`와 `wide`가, 겨울 신발 질문에는 `winter`, `shoes`, `wide`가 들어 있다.

| id | 이름 | 단어 가중치(`TERM_WEIGHT`, 질문과 상관없음) | 번호 질문 점수 · 순위 | 겨울 신발 질문 점수 · 순위 |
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

- 질문 단어가 없는 청크는 키워드 검색이 돌려주지 않는다(점수 0, 순위 없음).
- 같은 단어를 가진 청크끼리 가중치가 다른 것은 "단어가 그 청크에 자주 나오는 정도"가 달라서다. lib 주석에 적고, 개발자 노트의 BM25 설명과 잇는다. 같은 청크의 같은 단어는 어느 질문에서나 가중치가 같다. 예를 들어 D의 발볼 넓- 1.7은 두 질문에서 같다.
- 후보(앞 4개)는 번호 질문이 **D, A, N1, N2**, 겨울 신발 질문이 **B, E, C, H**다.

### 벡터 검색의 후보(20강 lib 그대로, 구역 2개)

| 질문 | 앞 4개(거리) | 5위 |
|---|---|---|
| 번호 | N1 0.4 · N2 0.6 · N3 0.7 · J 0.9 | D 1.7(후보 밖) |
| 겨울 신발 | A 0.6 · C 0.7 · D 0.9 · B 1.1 | E 1.2 |

### 합치기(RRF, 점수 × 1,000)

| 질문 | 순서 | 줄(벡터 순위 · 키워드 순위 → 점수) |
|---|---|---|
| 번호 | N1 · N2 · **D** · A · N3 · J | N1 1 · 3 → 32.266, N2 2 · 4 → 31.754, D — · 1 → 16.393, A — · 2 → 16.129, N3 3 · — → 15.873, J 4 · — → 15.625 |
| 겨울 신발 | B · C · A · E · **D** · H | B 4 · 1 → 32.018, C 2 · 3 → 32.002, A 1 · — → 16.393, E — · 2 → 16.129, D 3 · — → 15.873, H — · 4 → 15.625 |

- 두 목록에 모두 든 청크가 앞에 오고, 한 목록에만 든 청크는 그 목록의 순위대로 온다. 동점은 없다.
- B와 C는 순위 합이 같지만(5) 1위를 받은 B가 조금 앞선다. 5단계 개발자 노트에서 "60을 더해서 1위의 점수가 지나치게 커지지 않게 하지만, 1위는 여전히 조금 유리해요"로 한 번 말한다.

### 재순위화(재순위 점수, 예시)

| 질문 | 점수 | 재순위화한 순서(앞 5개 · 앞 6개 같음) | 옮김(`was`) |
|---|---|---|---|
| 번호 | D 0.94 · N1 0.41 · N2 0.38 · A 0.30 · N3 0.27 · J 0.22 | **D** · N1 · N2 · A · N3 · J | D 3 → 1(↑2), N1 1 → 2(↓1), N2 2 → 3(↓1). 세 줄 |
| 겨울 신발 | A 0.91 · D 0.87 · C 0.52 · E 0.40 · B 0.33 · H 0.08 | **A · D** · C · E · B · H | A 3 → 1(↑2), D 5 → 2(↑3), C 2 → 3(↓1), B 1 → 5(↓4). 네 줄(12절 8) |

- 필요한 청크가 두 질문 모두에서 다른 후보보다 점수가 높다(테스트).
- 앞 3개만 재순위화하면 겨울 신발 질문의 D(5위)가 후보에 들지 못해서, 가져온 3개는 A, C, B다(50%).

### 조합별 결과(가져올 개수 3)

| 조합 | 번호 질문: 가져온 3개 · 비율 · 토큰 | 겨울 신발 질문: 가져온 3개 · 비율 · 토큰 | 평균 비율 | 평균 토큰 | 시간 |
|---|---|---|---|---|---|
| 벡터만 | N1 · N2 · N3 · 0% · 380 | A · C · D · 100% · 380 | 50% | 380 | 250 |
| 키워드만 | D · A · N1 · 100% · 380 | B · E · C · 0% · 430 | 50% | 405 | 40 |
| 벡터 + 키워드 | N1 · N2 · D · 100% · 380 | B · C · A · 50% · 430 | 75% | 405 | 250 |
| 셋 다 | D · N1 · N2 · 100% · 380 | A · D · C · 100% · 380 | **100%** | 380 | 350 |
| (벡터 + 재순위화, 직접 해 보기에 없음) | N1 · N2 · N3 · 0% | A · D · C · 100% | 50% | 380 | 330 |
| (키워드 + 재순위화, 직접 해 보기에 없음) | D · N1 · N2 · 100% | C · E · B · 0% | 50% | 405 | 120 |

토큰은 상품 설명이 100 + 머리글 20, 공지가 150 + 20, 지시가 20이다. 가져온 3개에 공지가 하나 있으면 430, 셋 다 상품이면 380이다. 평균 토큰 405는 (380 + 430) ÷ 2다.

### 재순위화할 후보 수(8단계 표, 셋 다)

| 후보 수 | 검색 시간 | 평균 재현율 |
|---|---|---|
| 3 | 310 | 75% |
| 5 | 350 | 100% |
| 6(모두) | 370 | 100% |

## 4. 지표 칩

20강과 같은 셋을 같은 이름과 아이콘으로 쓴다(12절 1).

| id | 이름 | 아이콘 | 단위 | 좋아지는 쪽 |
|---|---|---|---|---|
| `fetched` | 가져온 양 / Tokens fetched | `file` | 토큰 | 적을수록 |
| `time` | 검색 시간 / Search time | `timer` | 밀리초 | 짧을수록 |
| `recall` | 재현율 / Recall | `pick` | % | 높을수록 |

| 단계 | 질문 | 가져온 양 | 검색 시간 | 재현율 | tone의 기준 |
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

> 아래 두 표는 1차 초안이다. 구현한 자리와 단계마다 보이는 것은 13-3절이 맞다(질문 말풍선 없음, 모델과 휴대폰은 넓은 배치만, 좁은 배치는 카드를 단계마다 뺌).

| id | 종류 | 넓은 배치(초안) | 좁은 배치(초안) | 내용 · 나오는 단계 |
|---|---|---|---|---|
| `phone` | device | (−40, 480) | 없음(`only:'wide'`) | 고객. 1 ~ 9단계 |
| `vector` | card `near` | (−300, −140) | (−80, −140) | "벡터 검색" / "Vector search", role `data`. 1 ~ 10단계, 2 · 3단계는 `state:'dead'`(꺼 둠) |
| `keyword` | card `search` | (−300, 120) | (−80, 60) | "키워드 검색" / "Keyword search", role `tool`. 2 ~ 10단계 |
| `merge` | card `merge` | (−60, −10) | (110, −40) | "합치기" / "Merge", role `system`. 4 ~ 10단계 |
| `rerank` | card `sort` | (130, −10) | (290, −40) | "재순위 모델" / "Reranker", role `model`. 7 ~ 10단계 |
| `model` | card(`shopModel`) | (320, 150) | (420, 150) | 모델. 1 ~ 9단계(10단계에는 없다. 20강처럼 요약표와 자리가 겹치기 때문이다) |
| `list` | bars(N3) | [7.4, 0.3](오른쪽 위 빈 자리) | [0.1, 9.9] 폭 가득 | 순위 목록. 1 · 2 · 3 · 5 · 6 · 7 · 8단계 |
| `evalPanel` | panel | [7.4, 0.3], 폭 300 | [0.12, 8.6], 폭 330 | 9단계 "평가 세트의 재현율" 세 줄(질문 둘 + 평균) |
| `ask` | bubble | 휴대폰 위, 폭 210 | 없음 | 번호 질문(1 · 2 · 4 · 5 · 8) · 겨울 신발 질문(3 · 6 · 7) |
| `answer` | bubble | 모델 오른쪽, 폭 240 | 없음 | 1 · 3 · 5 · 6 · 7 · 8단계(1절 표) |
| `panel` | panel | [7.4, 0.3], 폭 330 | [0.12, 8.6], 폭 330 | 10단계 요약표(`stackTight`) |
| `legend` | legend | [0.2, 0.15] | [0.12, 0.12] | 질문 · 청크 · 모델이 쓴 토큰(20강과 같다) |

- **자리 원칙**: 검색기 둘을 왼쪽 뒤에서 앞으로 나란히 놓고, 합치기 → 재순위 모델 → 모델이 오른쪽 앞으로 한 줄로 이어지게 한다(아이소메트릭에서 읽는 순서). 카드 자리는 모든 단계에서 같고, 나중 단계에 들어오는 카드는 그 자리에 나타나기만 한다. 좌표는 초안이고 배치 테스트(맞춤 k ≥ 0.5, 겹침 0)로 고친다.
- **지도는 그리지 않는다.** 20강의 지도(290)와 카드 다섯을 함께 두면 넓은 배치 600과 654에서 맞춤이 무너진다. 8.2 예산표에서 고친 "하이브리드 검색" 줄도 지도 없이 0.58이다. 20강과 이어진다는 것은 목록 값(거리 0.4 · 0.6 · 0.7, "5위 · 1.7")과 본문으로 알린다.
- **저장소도 그리지 않는다**(20강 4단계부터와 같다). 청크 수는 1단계 본문에서 말한다.
- **한 단계에 무거운 카드는 하나만 둔다**(좁은 배치). 목록, 9단계 평가 패널, 10단계 요약표 가운데 하나다. 말풍선은 모두 넓은 배치에만 둔다.
- **꺼 둔 요소**는 `state:'dead'`(회색 몸)로 그린다. `ghost`는 "아직 나오지 않은 자리"를 뜻하므로 쓰지 않는다(12절 6). 처음 나오는 2단계의 본문에서 한 문장으로 설명한다.

**보이는 것(단계 × 물체)**

| 단계 | 휴대폰 · 말풍선 | 벡터 | 키워드 | 합치기 | 재순위 | 모델 | 목록 · 패널 |
|---|---|---|---|---|---|---|---|
| 1 | 넓 | 켬 | — | — | — | 있음 | 목록 |
| 2 · 3 | 넓 | 꺼 둠 | 켬 | — | — | 있음 | 목록 |
| 4 | 넓(질문만) | 켬 | 켬 | 있음 | — | 있음 | 없음 |
| 5 · 6 | 넓 | 켬 | 켬 | 있음 | — | 있음 | 목록 |
| 7 · 8 | 넓 | 켬 | 켬 | 있음 | 있음 | 있음 | 목록 |
| 9 | 넓(질문 없음, 답 없음) | 고른 값 | 고른 값 | 켬 / 꺼 둠 | 켬 / 꺼 둠 | 있음 | 평가 패널 |
| 10 | — | 켬 | 켬 | 있음 | 있음 | — | 요약표 |

### 선

> 선의 끝점과 다리 선은 13-3절이 맞다. 선에는 이름을 달지 않는다(`ask`의 "질문"도 뺐다, 13-3).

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

- 9단계는 조작 값과 상관없이 합치기 → 재순위 → 모델 선을 늘 그린다. 꺼 둔 요소는 받은 목록을 그대로 넘긴다고 본문에서 한 문장으로 말한다. 그래서 조작 값을 바꿔도 선과 카드의 자리가 같다.
- `vecDirect`와 `kwDirect`는 합치기와 재순위 카드가 아직 없는 단계에만 있어서, 나중 카드의 바닥을 지나지 않는다.
- 이름을 달면 카드의 이름 라벨과 자리가 겹치므로 선에는 이름을 달지 않는다(20강의 가져오기 선과 같은 이유).

### 흐름

| 단계 | 흐름 |
|---|---|
| 1 | 질문(ask) → 청크 ×3(vecDirect) → 못 찾음 답 토큰 |
| 2 | 질문 → 청크 ×3(kwDirect). 답 없음(본문에서 재현율만 말한다) |
| 3 | 겨울 신발 질문 → 청크 ×3(kwDirect) → 못 찾음 · 신발 답 |
| 4 | 질문 → 후보 ×4(vecOut)와 후보 ×4(kwOut)가 함께 → `after: [vec, kw]` 청크 ×3(mergeOut). 키워드 묶음은 바로 출발하고 벡터 묶음은 0.4초 늦게 출발해서, 벡터 검색이 더 오래 걸린다는 것을 보여 준다(본문 "그림은 느리게") |
| 5 · 6 | 4단계와 같은 두 묶음 → 청크 ×3(mergeOut) → 답 |
| 7 · 8 | 두 묶음 → `after` 후보 ×5(toRerank, 8단계) · ×6(7단계) → 청크 ×3(rerankOut) → 답 |
| 9 | 켠 검색기의 묶음만 → toRerank → rerankOut. 답 없음 |
| 10 | 정지 |

### 순위 목록의 단계별 상태

줄 id의 접두어는 단계 1 ~ 8에서 차례로 `vn` · `kn` · `kw` · (4단계 목록 없음) · `mn` · `w` · `w` · `w3`이다. **id가 같으면 줄이 옮겨 가는 것으로 그려지므로**, 실제로 줄이 움직이는 6 → 7단계만 id가 겹치게 했다. 1 → 2단계의 D와 7 → 8단계의 A, D는 서로 다른 그림이라 움직여 보이면 안 된다(테스트).

| 단계 | 제목(ko / en) | 줄(값) | 라벨 | numbered | cutAfter | mark | was | bars |
|---|---|---|---|---|---|---|---|---|
| 1 | 번호 질문 · 벡터 검색 / Number question · vector search | N1 0.4 · N2 0.6 · N3 0.7 · D "5위 · 1.7" / "#5 · 1.7" | 없음 | 없음 | 3 | D miss | — | 있음(`barP`) |
| 2 | 번호 질문 · 키워드 검색 / Number question · keyword search | D 8.6 · A 2.3 · N1 2.2 · N2 2.1 | 없음 | 있음 | 3 | D hit | — | 있음(점수 ÷ 8.6) |
| 3 | 겨울 신발 질문 · 키워드 검색 | B 4.1 · E 3.6 · C 3.0 · A "5위 · 2.3" · D "11위 · 1.7" | 없음 | 없음 | 3 | A · D miss | — | `false`(줄 "11위 · 1.7"이 넓다. 20강 6단계와 같은 이유) |
| 5 | 번호 질문 · 합친 목록 / Number question · merged list | N1 ×2 · N2 ×2 · D ×1 · A ×1 · N3 ×1 · (외 1) | [벡터 1][키워드 3] · [벡터 2][키워드 4] · [키워드 1] · [키워드 2] · [벡터 3] | 있음 | 3 | D hit | — | `false` |
| 6 | 겨울 신발 질문 · 합친 목록 | B ×2 · C ×2 · A ×1 · E ×1 · D ×1 · (외 1) | [벡터 4][키워드 1] · [벡터 2][키워드 3] · [벡터 1] · [키워드 2] · [벡터 3] | 있음 | 3 | A hit, D miss | — | `false` |
| 7 | 겨울 신발 질문 · 재순위화한 목록 / Winter question · reranked list | A 0.91 · D 0.87 · C 0.52 · E 0.40 · B 0.33 · (외 1) | 없음 | 있음 | 3 | A · D hit | A 3 · D 5 · C 2 · E 4 · B 1 | `false` |
| 8 | 겨울 신발 질문 · 앞 3개만 재순위화 / Winter question · top 3 reranked | A 0.91 · C 0.52 · B 0.33 · E "—" · D "—" · (외 1) | 없음 | 있음 | 3 | A hit, D miss | A 3 · C 2 · B 1 · E 4 · D 5 | `false` |

- 값 글자: 거리는 소수 한 자리(20강), 키워드 점수는 소수 한 자리, 재순위 점수는 소수 두 자리로 적는다. 합친 줄은 라벨에 검색기와 순위를 함께 적고("벡터 1" · "키워드 3", 2차 검토), 값 칸에는 그 청크가 든 목록 수 "×2" · "×1"을 적는다(두 언어 같음). 값 칸을 비우면 엔진이 막대의 비율을 "0%"로 적는다(구현한 뒤 화면에서 찾음). 5단계 본문에서 "×2는 두 목록에 모두 든 청크"라고 말한다. 재순위화하지 않은 줄(8단계 4 ~ 6위)은 "—"다.
- 라벨(`BarTag`)은 합친 목록(5, 6단계)에만 붙인다. 벡터는 `{ text: 벡터 N / Vector N, short: 벡N / VN, role: 'data' }`, 키워드는 `{ text: 키워드 N / Keyword N, short: 키N / KN, role: 'tool' }`이고, 카드의 역할 색과 같다. 둘 다 있으면 [벡터][키워드] 순서로 적는다. 재순위화한 목록(7, 8단계)에서는 줄 폭이 모자라 라벨을 떼고 `was` 화살표 글자만 둔다(13-3).
- `maxRows`: 넓 5 · 좁 5. 합친 목록은 6줄이라 "외 1"(J · H)이 붙는다. `cutAfter` 3은 보이는 줄 안에 있다.
- `was`는 늘 그 질문의 합친 목록 순위다(테스트). 8단계는 6, 7단계와 같은 겨울 신발 질문을 앞 3개만 재순위화한 그림이라, 7 → 8단계에서 줄이 옮겨 가 보이지 않도록 id 접두어를 `w3-`로 바꾼다.
- 7단계에서 B는 1 → 5로 내려가고(↓4), H(6위)는 "외 1" 안에 남는다.

### 9단계 평가 패널

| 줄 | ko | en | 값 |
|---|---|---|---|
| 1 | 번호 질문 | The number question | 고른 조합의 번호 질문 비율 |
| 2 | 겨울 신발 질문 | The winter question | 겨울 신발 질문 비율 |
| 3(`strong`) | 평균 | Average | 칩과 같은 값 |

제목은 "평가 세트의 재현율" / "Recall on the eval set"이고 `stackTight`를 쓴다.

### 10단계 요약표

| 이름 | 값(ko / en) |
|---|---|
| 벡터 검색 | 뜻이 가까운 청크, 250밀리초 / Close in meaning, 250 ms |
| 키워드 검색 | 같은 단어가 든 청크, 40밀리초 / Same words, 40 ms |
| 합치기 | 순위로 매긴 점수를 더해요 / Adds points by rank |
| 재순위화 | 앞 5개, 100밀리초 / Top 5, 100 ms |
| 가져올 개수 | 3개, 380토큰 / 3, 380 tokens |

폭 330, `stackTight`, `word: true`(20강과 같다).

## 6. 단계

| # | 짧은 이름 | 종류 | 제목(ko / en) | 칩 |
|---|---|---|---|---|
| 1 | 상품 번호 / Product number | problem | 벡터 검색만으로는 상품 번호를 못 찾아요 / Vector search alone can't find a product number | 380 · 250 · 0% |
| 2 | 키워드 검색 / Keyword search | technique | 키워드 검색은 30412가 든 청크를 1위로 찾아요 / Keyword search puts the chunk with 30412 first | 380 · 40 · 100% |
| 3 | 키워드의 한계 / Keyword gap | problem | 키워드 검색만으로는 겨울 신발 질문을 놓쳐요 / Keyword search alone misses the winter question | 430 · 40 · 0% |
| 4 | 함께 돌리기 / Run both | setup | 두 검색기를 동시에 돌려요 / Run both searchers at the same time | — · 250 · — |
| 5 | 합치기 / Merge | technique | 두 목록을 순위로 합쳐요 / Merge the two lists by rank | 380 · 250 · 100% |
| 6 | 합친 뒤 / After merging | problem | 합치기만 하면 겨울 신발 질문에서 패딩 슬립온이 밀려요 / Merging alone pushes the padded slip-ons out on the winter question | 430 · 250 · 50% |
| 7 | 재순위화 / Rerank | solution | 재순위 모델이 후보의 순서를 다시 매겨요 / A reranker puts the candidates in a new order | 380 · 370 · 100% |
| 8 | 후보 수 / Candidates | tradeoff | 재순위화할 후보 수를 골라요 / Choose how many candidates to rerank | 380 · 350 · 100% |
| 9 | 켜고 끄기 / On and off | insight | 구성 요소를 켜고 끄며 비교해 봐요 / Turn the parts on and off and compare | 고른 값 |
| 10 | 복습 / Recap | recap | 하이브리드 검색과 재순위화 / Hybrid search and reranking | — |

목표가 체크되는 단계는 2, 3, 5, 7, 8이다. 수사 의문문과 대조문은 20강의 정규식 `KO_CONTRAST`와 `EN_CONTRAST`로 초안을 확인하며 고쳤고, 걸리는 곳은 0이다("만 보고 … 않아요", "아니라서", "is the" 같은 표현을 피했다).

### 단계별 글(초안)

수는 모두 lib에서 끼워 넣는다. 아래 글에 적힌 수가 그 값이다. 영어는 줄임말로 통일한다(can't, doesn't, it's, they're, don't).

**1. 상품 번호 (problem)**

- ko 1: `지난 레슨 끝에서 한 고객이 <b>"상품 번호 30412 발볼 넓어요?"</b>라고 물었어요. 30412는 패딩 슬립온의 번호이고, 패딩 슬립온 청크에 그대로 적혀 있어요.`
- ko 2: `벡터 검색은 질문 점에서 가까운 청크를 가져와요. 질문 점이 발볼을 다룬 청크들 사이에 놓여서, 가까운 3개는 발볼 넓은 샌들, 구두, 등산화예요. 패딩 슬립온은 1.7 떨어진 5위라서 가져올 3개에 들지 못했고, 챗봇은 상담원에게 연결하겠다고 답했어요. 재현율은 0%예요.`
- ko 3: `이 레슨에서는 글자로 찾는 검색을 하나 더 쓰고, 두 검색의 결과를 합친 뒤 후보의 순서를 다시 매겨요(재순위화). 청크는 지난 레슨처럼 200만 개이고, 수는 모두 설명을 위한 예시예요.`
- en 1: `At the end of the last lesson, a customer asked, <b>"Does product 30412 run wide?"</b> The number 30412 belongs to the padded slip-ons, and it's written right there in their chunk.`
- en 2: `Vector search fetches the chunks closest to the question point. The question point lands among the wide-fit chunks, so the 3 closest are the wide sandals, the wide dress shoes and the wide hiking boots. The padded slip-ons are number 5, 1.7 away, outside the chunks fetched, and the chatbot handed the customer to an agent. Recall is 0%.`
- en 3: `This lesson adds a second search that matches text, then merges the two results and reranks them. The store still holds 2 million chunks, and all the numbers are examples.`
- 콜아웃 `insight`: `임베딩은 글의 뜻을 나타내므로, 뜻이 거의 없는 번호는 질문 점의 자리를 거의 바꾸지 못해요.` / `An embedding carries the meaning of the text, and a number with almost no meaning barely moves the question point.`
- 개발자 노트: `벡터 검색은 상품 번호, 주문 번호, 상품 이름, 드문 단어가 든 질문을 흔히 놓쳐요. 실제 질문 기록에서 답을 찾지 못한 질문을 모아 평가 세트에 더해 두면, 이 레슨의 방법을 적용한 뒤 나아졌는지 잴 수 있어요. 번호처럼 형식이 정해진 값은 열아홉 번째 레슨의 메타데이터로 저장해 두고 골라낼 수도 있어요.` 영어도 같은 뜻으로 쓴다.
- 달라진 점: `+ 고객의 휴대폰 · 벡터 검색 · 모델`, `+ 목록: 벡터 검색의 가까운 3개와 선 아래의 놓친 패딩 슬립온`, `+ 말풍선: 번호 질문, 챗봇의 못 찾음 답`.

**2. 키워드 검색 (technique)**

- ko 1: `키워드 검색은 질문의 단어가 글자 그대로 든 청크를 찾아요. 열네 번째 레슨의 출처 대조처럼 글자를 비교하는 방식이에요. 단어마다 그 단어가 든 청크의 목록을 미리 만들어 두고, 질문이 오면 질문에 든 단어의 목록만 읽어요.`
- ko 2: `드문 단어가 든 청크일수록, 질문의 단어가 자주 나오는 청크일수록 점수가 높아요. 그림의 청크 가운데 30412가 든 것은 패딩 슬립온 하나라서, 이 청크가 8.6점으로 1위예요. 앞의 3개를 가져오면 재현율은 100%예요.`
- ko 3: `질문 단어가 든 청크는 4만 개쯤이라 검색 시간은 40밀리초예요. 이번에는 벡터 검색을 꺼 두었고, 꺼 둔 요소는 회색으로 그렸어요.`
- en 1: `Keyword search finds chunks that contain the question's words exactly as written. It's the same idea as the exact-text match in the fourteenth lesson. For each word, it keeps a list of the chunks that contain it, and when a question comes in, it reads only the lists for the question's words.`
- en 2: `A chunk scores higher when it has rare words from the question, and when those words show up often in it. Among the chunks in the picture, only the padded slip-ons contain 30412, so that chunk comes first with a score of 8.6. Fetching the top 3 brings recall to 100%.`
- en 3: `About 40,000 chunks contain the question's words, so search time is 40 ms. Vector search is turned off for now, and parts that are off are drawn in gray.`
- 콜아웃 `tip`: `키워드 검색은 뜻을 보지 않아서, 질문과 같은 단어가 든 청크만 찾아요.` / `Keyword search doesn't look at meaning, so it finds only chunks that share the question's words.`
- 개발자 노트: `키워드 검색에는 흔히 BM25를 써요. 드문 단어일수록, 한 청크에 자주 나오는 단어일수록 점수를 높게 주되, 여러 번 나온다고 점수가 끝없이 오르지는 않게 해요. 단어마다 그 단어가 든 청크의 목록을 적어 둔 구조를 역색인(inverted index)이라고 해요. 한국어는 "넓어요", "넓음"처럼 형태가 바뀌는 단어가 많아서, 형태소 분석기로 기본형을 맞춰 두어야 같은 단어로 찾을 수 있어요. 상품 번호처럼 붙여 쓰는 글은 몇 글자씩 끊어 저장하는 방법도 써요.` 영어도 같은 뜻으로 쓴다.
- 달라진 점: `+ 키워드 검색`, `~ 벡터 검색: 꺼 둠(회색)`, `~ 목록: 키워드 점수 순 4줄, 앞 3개 아래에 선`, `- 못 찾음 답`.

**3. 키워드의 한계 (problem)**

- ko 1: `이번에는 지난 레슨의 첫 질문을 키워드 검색으로 찾아요. 고객은 <b>"겨울에 신을 발볼 넓은 신발 있어요?"</b>라고 물었어요.`
- ko 2: `앞에 온 청크는 겨울 신상품 공지, 방한 운동화, 털 안감 부츠예요. "겨울", "신발" 같은 질문 단어가 든 글이에요. 필요한 청크인 스노 부츠와 패딩 슬립온은 5위와 11위로 밀렸어요. 두 청크에는 발볼이 넓다고 적혀 있지만, 겨울에 신는다는 내용은 "눈길", "패딩" 같은 다른 단어로 적혀 있어서 질문과 겹치는 단어가 하나예요.`
- ko 3: `재현율은 0%로 떨어졌고, 모델이 받은 글에 맞는 신발이 없어서 챗봇은 상담원에게 연결하겠다고 답했어요. 겨울 신상품 공지는 150토큰짜리 공지라서 가져온 양은 430토큰이에요. 지난 레슨의 벡터 검색은 이 질문에 필요한 두 청크를 다 찾았어요.`
- en 1: `This time, keyword search takes the first question from the last lesson. The customer asked, <b>"Do you have winter shoes for wide feet?"</b>`
- en 2: `The chunks at the top are the winter arrivals notice, the insulated sneakers and the fleece-lined boots, which use the question's words like "winter" and "shoes" again and again. The needed chunks, the snow boots and the padded slip-ons, fall to number 6 and number 7. Those two say the fit is wide and talk about winter with other words, like snow and padding, so they share one word with the question.`
- en 3: `Recall drops to 0%, and with no matching shoes in what it got, the chatbot handed the customer to an agent. The winter arrivals notice is a 150-token notice, so 430 tokens are fetched. In the last lesson, vector search found both chunks for this question.`
- 콜아웃 `insight`: `벡터 검색은 뜻으로, 키워드 검색은 글자로 찾아서 둘은 서로 다른 청크를 놓쳐요.` / `Vector search finds by meaning and keyword search finds by text, so each one misses different chunks.`
- 개발자 노트: `같은 뜻을 다른 단어로 쓰면 키워드 검색은 찾지 못해요. 동의어 목록으로 질문 단어를 늘리는 방법이 있지만, 목록을 계속 관리해야 해요. 공지처럼 질문 단어를 되풀이하는 글이 앞에 오면 출처 메타데이터로 걸러 내거나 점수를 낮춰요.` 영어도 같은 뜻으로 쓴다.
- 달라진 점: `~ 말풍선: 겨울 신발 질문과 못 찾음 답`, `~ 목록: 앞 3개와 선 아래의 놓친 스노 부츠 · 패딩 슬립온`.

**4. 함께 돌리기 (setup)**

- ko 1: `다시 번호 질문으로 돌아와서, 이번에는 두 검색기를 함께 써요. 챗봇은 같은 질문을 벡터 검색과 키워드 검색에 동시에 보내고, 검색기마다 앞의 청크 4개를 후보로 받아요. 이렇게 두 검색을 함께 쓰는 방법을 하이브리드 검색이라고 불러요.`
- ko 2: `두 검색을 동시에 돌리므로, 검색 시간은 더 오래 걸리는 벡터 검색의 250밀리초 그대로예요. 하나씩 차례로 돌리면 40밀리초가 더 들어요. 두 후보 목록은 합치기 카드로 모이고, 어떻게 합치는지는 다음 단계에서 봐요. 그림은 눈으로 따라갈 수 있게 실제보다 느리게 그렸어요.`
- en 1: `Back to the number question, now with both searchers. The chatbot sends the same question to vector search and keyword search at once, and each searcher hands back its top 4 chunks as candidates. Using both searches together like this is called hybrid search.`
- en 2: `Since the two run at the same time, search time stays at the 250 ms vector search takes. Running them one after the other would add 40 ms. The two candidate lists meet at the merge step, which the next step covers. The picture runs slower than this so you can follow it.`
- 콜아웃 `tip`: `키워드 검색은 질문 단어의 목록만 읽어서, 벡터 검색보다 먼저 끝나요.` / `Keyword search reads only the lists for the question's words, so it finishes before vector search.`
- 개발자 노트: `두 검색은 비동기로 함께 호출하고, 둘 다 돌아오면 합쳐요. 검색기마다 후보는 흔히 20 ~ 100개를 받아요. 이 예시는 그림에 들어가도록 4개만 받았어요. 검색기마다 메타데이터 필터를 따로 걸 수도 있어요.` 영어도 같은 뜻으로 쓴다.
- 달라진 점: `~ 벡터 검색: 다시 켬`, `+ 합치기`, `+ 벡터 검색 → 합치기, 키워드 검색 → 합치기: 후보 4개씩`, `- 목록 · 답 말풍선`.

**5. 합치기 (technique)**

- ko 1: `벡터 검색의 값은 거리이고 키워드 검색의 값은 점수라서, 두 값을 그대로 더할 수 없어요. 그래서 합칠 때는 순위만 써요. 목록마다 순위가 높은 청크에 점수를 더 많이 주고, 두 목록에서 받은 점수를 더해요.`
- ko 2: `두 목록에 모두 든 청크는 점수를 두 번 받아 앞으로 와요. 발볼 넓은 샌들은 벡터 검색 1위, 키워드 검색 3위라서 합친 목록의 1위예요. 패딩 슬립온은 키워드 검색 목록에만 들었지만 그 목록의 1위라서, 합친 목록의 3위에 들었어요.`
- ko 3: `가져온 앞의 3개에 패딩 슬립온이 들어서 재현율은 100%가 됐고, 챗봇은 30412의 발볼이 넓다고 답했어요. 줄 끝의 라벨에는 그 청크를 찾은 검색기를 적었어요.`
- en 1: `Vector search gives distances and keyword search gives scores, so the two can't be added as they are. Merging uses ranks alone. Each list gives more points to higher ranks, and the points from the two lists are added up.`
- en 2: `A chunk in both lists gets points twice and moves up. The wide sandals are number 1 in vector search and number 3 in keyword search, so they're first in the merged list. The padded slip-ons appear only in the keyword list, but as number 1 there, they make it to third.`
- en 3: `Fetching the top 3 now brings in the padded slip-ons, recall reaches 100%, and the chatbot answers about the fit of 30412. The tags at the end of each row show which searcher found that chunk.`
- 콜아웃 `insight`: `순위만 쓰면 재는 단위가 다른 두 검색의 결과도 한 목록으로 합칠 수 있어요.` / `Merging uses ranks alone, so it can combine two searches that measure in different units.`
- 개발자 노트: `이 방법을 RRF(reciprocal rank fusion)라고 해요. 청크마다 목록별로 1 ÷ (60 + 순위)를 더해요. 분모에 60을 더해서 1위의 점수가 지나치게 커지지 않게 하지만, 1위는 여전히 조금 유리해요. 검색기마다 가중치를 다르게 줄 수도 있고, 두 검색의 점수를 0에서 1 사이로 맞춘 다음 가중치를 곱해 더하는 방법도 있어요. 합치는 데는 1밀리초도 들지 않아요.` 영어도 같은 뜻으로 쓴다.
- 달라진 점: `+ 목록: 합친 목록(줄 끝에 찾은 검색기 라벨)`, `+ 합치기 → 모델: 앞 3개`, `+ 말풍선: 번호 질문의 답`.

**6. 합친 뒤 (problem)**

- ko 1: `겨울 신발 질문도 같은 방법으로 찾았어요. 겨울 신상품 공지가 벡터 검색 4위, 키워드 검색 1위로 두 목록에 모두 들어서 합친 목록의 1위가 됐어요. 털 안감 부츠도 두 목록에 모두 들어서 2위예요.`
- ko 2: `패딩 슬립온은 벡터 검색 목록에만 3위로 들어서, 합친 목록에서는 5위로 밀렸어요. 가져온 3개에 스노 부츠는 들었지만 패딩 슬립온은 빠져서, 재현율은 50%이고 답에서도 패딩 슬립온이 빠졌어요.`
- ko 3: `합칠 때는 순위로만 점수를 매기고, 청크의 글은 읽지 않아요.`
- en 1: `The winter question goes through the same steps. The winter arrivals notice is number 4 in vector search and number 1 in keyword search, so it ends up first in the merged list. The fleece-lined boots are in both lists too and come second.`
- en 2: `The padded slip-ons are in the vector list alone, at number 3, so they fall to fifth in the merged list. The snow boots make the top 3 and the padded slip-ons miss it, so recall is 50% and the answer leaves them out.`
- en 3: `Merging scores chunks by rank, and it doesn't read their text.`
- 콜아웃 `warn`: `두 목록에 모두 든 청크가 앞으로 오므로, 합친 순서 그대로 가져오면 필요한 청크가 밀릴 수 있어요.` / `Chunks found by both searchers move to the front, so fetching in merged order can push a needed chunk out.`
- 개발자 노트: `합친 결과도 평가 세트로 재요. 검색기의 가중치나 후보 수를 바꾸면 이 순서가 달라져요. 이 예시에서는 공지가 앞에 왔는데, 실제 서비스에서도 질문 단어를 되풀이하는 글이 합친 목록의 위쪽에 자주 올라와요.` 영어도 같은 뜻으로 쓴다. "왔는데"의 "-는데"는 한 레슨에 세 번까지만 쓰는 규칙에 넣어 센다.
- 달라진 점: `~ 말풍선: 겨울 신발 질문과 빠진 답`, `~ 목록: 겨울 신발 질문의 합친 목록, 선 아래의 놓친 패딩 슬립온`.

**7. 재순위화 (solution)**

- ko 1: `재순위 모델은 질문과 청크 하나를 함께 읽고, 그 청크가 질문에 얼마나 맞는지 0에서 1 사이의 점수를 매기는 작은 모델이에요. 답을 쓰는 모델과는 따로 돌아가요. 임베딩 모델은 질문과 청크를 하나씩 따로 임베딩으로 바꿨고, 재순위 모델은 둘을 함께 읽어요.`
- ko 2: `합친 목록의 후보 6개를 이 점수로 재순위화했어요. 스노 부츠가 3위에서 1위로, 패딩 슬립온이 5위에서 2위로 올라왔고, 겨울 신상품 공지는 5위로 내려갔어요.`
- ko 3: `가져온 3개에 필요한 두 청크가 모두 들어서 재현율은 100%이고, 가져온 양도 380토큰으로 줄었어요. 그 대신 후보 하나에 20밀리초씩 모두 120밀리초가 더 들어서, 검색 시간은 370밀리초가 됐어요.`
- en 1: `A reranker is a small model that reads the question and one chunk together and scores how well the chunk fits, from 0 to 1. It runs separately from the model that writes answers. The embedding model turned the question and each chunk into embeddings separately, and the reranker reads the two together.`
- en 2: `The 6 candidates in the merged list were reranked by this score. The snow boots move from third to first, the padded slip-ons from fifth to second, and the winter arrivals notice drops to fifth.`
- en 3: `Both needed chunks are in the top 3, so recall is 100%, and tokens fetched drop to 380. Reranking takes 20 ms per candidate, 120 ms more in all, so search time grows to 370 ms.`
- 콜아웃 `insight`: `재순위 모델은 받은 후보 안에서만 순서를 바꿔요. 후보에 없는 청크는 올리지 못해요.` / `A reranker only reorders the candidates it gets. It can't bring up a chunk that isn't among them.`
- 개발자 노트: `질문과 청크를 함께 읽는 재순위 모델을 크로스 인코더(cross-encoder)라고 해요. 임베딩 모델처럼 둘을 따로 읽는 모델은 바이 인코더(bi-encoder)라고 해요. 함께 읽으면 순서를 더 정확하게 매길 수 있지만, 질문이 올 때마다 청크를 새로 읽어야 해서 미리 계산해 둘 수 없어요. 답을 쓰는 모델에게 점수를 매기게 할 수도 있어요. 이 예시에서 벡터 검색만 켜고 재순위화하면, 번호 질문의 후보에 패딩 슬립온이 없어서 재현율은 0% 그대로예요.` 영어도 같은 뜻으로 쓴다.
- 달라진 점: `+ 재순위 모델, 합치기 → 재순위 모델 → 모델`, `~ 목록: 재순위화한 목록(옮겨 간 줄에 ↑ · ↓)`, `~ 말풍선: 맞는 답`, `~ 지표 칩: 가져온 양 380토큰(좋아짐) · 검색 시간 370밀리초(나빠짐) · 재현율 100%(좋아짐)`.
- 줄의 움직임: 6 → 7단계에서 id가 같은 줄이 자리를 바꾼다(translateY 420ms). 옮겨 가는 줄은 넷이다(12절 8).

**8. 후보 수 (tradeoff)**

- ko 1: `재순위화에 걸리는 시간은 후보 수만큼 늘어요. 합친 목록의 앞 3개만 재순위화하면 60밀리초, 5개면 100밀리초, 6개 모두면 120밀리초예요.`
- ko 2: `재현율은 평가 세트의 두 질문으로 재서 평균해요. 앞 3개만 재순위화하면 겨울 신발 질문의 패딩 슬립온이 합친 목록의 5위라서 후보에 들지 못하고, 평균 재현율은 75%예요. 이 예시에서는 5개만 재순위화해도 두 질문 모두 재현율이 100%라서, 앞 5개를 재순위화하기로 해요. 그때 검색 시간은 350밀리초예요.`
- ko 3: `그림은 번호 질문의 결과예요. 합친 목록에서 3위였던 패딩 슬립온이 1위로 올라왔어요.`
- en 1: `Reranking time grows with the number of candidates: 60 ms for the top 3 of the merged list, 100 ms for the top 5 and 120 ms for all 6.`
- en 2: `Measure recall on the two questions in the eval set and average it, and reranking only the top 3 gives 75%. The padded slip-ons are fifth in the merged list for the winter question, so they never become candidates. In this example, the top 5 are enough for 100% on both questions, so the chatbot reranks the top 5. Search time is 350 ms.`
- en 3: `The picture shows the number question. The padded slip-ons, third in the merged list, move up to first.`
- 표(설명 칸, `captionHidden`): 캡션 "재순위화할 후보" / "Candidates to rerank", 머리 [재순위화할 후보 / Candidates] · [검색 시간(밀리초) / Time (ms)] · [재현율(두 질문 평균) / Recall (average)], 줄 3 · 310 · 75% / 5 · 350 · 100% / 6 · 370 · 100%.
- 콜아웃 `insight`: `재순위화할 후보가 많을수록 필요한 청크를 덜 놓치지만, 검색 시간은 늘어요.` / `More candidates to rerank means fewer needed chunks missed, and more search time.`
- 개발자 노트: `재순위화할 후보 수는 흔히 <code>top_n</code>이라는 설정이에요. 실제로는 20 ~ 100개를 재순위화하는 일이 많고, 시간은 후보 수와 청크 길이에 따라 늘어요. 여러 후보를 한 번에 묶어 읽게 하고, p95 검색 시간을 따로 기록해요.` 영어도 같은 뜻으로 쓴다.
- 달라진 점: `~ 말풍선: 번호 질문과 답`, `~ 목록: 앞 5개를 재순위화한 번호 질문의 목록`, `+ 설명 칸의 표: 재순위화할 후보 셋`, `~ 지표 칩: 검색 시간 350밀리초(좋아짐)`.

**9. 켜고 끄기 (insight, 직접 해 보기)**

- ko 1: `그림 아래 직접 해 보기의 "켜 둔 요소"에서 "벡터", "키워드", "벡터 + 키워드", "셋 다" 가운데 하나를 고를 수 있어요. "셋 다"를 고르면 벡터 검색, 키워드 검색, 재순위 모델을 모두 켜요.`
- ko 2: `지표 칩의 재현율과 가져온 양은 평가 세트의 두 질문을 평균한 값이에요. 회색은 꺼 둔 요소이고, 합치기나 재순위 모델을 꺼 두면 받은 목록이 그대로 넘어가요.`
- ko 3: `벡터 검색만 켜면 번호 질문을 놓치고, 키워드 검색만 켜면 겨울 신발 질문을 놓쳐서 재현율은 둘 다 50%예요. 두 검색기를 합치면 75%, 셋 다 켜면 100%이고, 검색 시간은 250밀리초에서 350밀리초로 늘어요.`
- en 1: `In Try it, under the picture, you can set "Parts on" to Vector, Keyword, Vector + keyword or All three. All three turns on vector search, keyword search and the reranker.`
- en 2: `In the metric chips, recall and tokens fetched are averages over the two questions in the eval set. Parts that are off are drawn in gray, and a merge step or reranker that's off passes its list along unchanged.`
- en 3: `Vector alone misses the number question and keyword alone misses the winter question, so each gets 50%. Merging the two gets 75%, and all three get 100%, with search time going from 250 ms to 350 ms.`
- 표: 캡션 "켜 둔 요소" / "Parts on", 머리 [켜 둔 요소] · [번호 질문(재현율)] · [겨울 신발 질문(재현율)] · [검색 시간(밀리초)], 줄 4개(3절 표의 값).
- 직접 해 보기: `{ type: 'choice', id: 'parts', label: 켜 둔 요소 / Parts on, options: vector 벡터 / Vector · keyword 키워드 / Keyword · both 벡터 + 키워드 / Vector + keyword · all 셋 다 / All three, initial: 'all' }`.
- 알림(announce): `켜 둔 요소: 벡터 + 키워드. 재현율 75%, 검색 시간 250밀리초, 가져온 양 405토큰.` / `Parts on: Vector + keyword. Recall 75%, search time 250 ms, 405 tokens fetched.` "75%,"처럼 수 뒤에 조사를 붙이지 않는다.
- 콜아웃 `insight`: `하이브리드 검색은 놓치는 청크를 줄이고, 재순위화는 가져올 개수를 늘리지 않고도 필요한 청크를 앞으로 올려요.` / `Hybrid search misses fewer chunks, and reranking moves the needed ones up without fetching more.`
- 개발자 노트: `구성 요소를 하나씩 빼면서 평가 세트로 재 보면 요소마다 하는 일이 보여요. 필요한 청크가 재순위화하기 전의 후보에 들었는지와 가져온 청크에 들었는지를 따로 기록하면, 어디에서 놓쳤는지 알 수 있어요.` 영어도 같은 뜻으로 쓴다.
- 달라진 점: `+ 직접 해 보기: 켜 둔 요소(처음은 셋 다)`, `~ 카드: 꺼 둔 것은 회색`, `+ 패널: 평가 세트의 재현율`, `+ 설명 칸의 표: 켜 둔 요소 넷`, `- 목록 · 말풍선`.

**10. 복습 (recap)**

- ko 1: `벡터 검색만 썼을 때는 번호 질문에 필요한 패딩 슬립온이 5위라서 빠졌어요. 키워드 검색은 30412가 든 그 청크를 1위로 찾았고, 두 목록을 순위로 합치자 가져온 3개에 들었어요.`
- ko 2: `겨울 신발 질문에서는 두 목록을 합치자 패딩 슬립온이 뒤로 밀렸어요. 재순위 모델로 앞 5개의 순서를 다시 매기자 두 질문 모두 재현율이 100%가 됐고, 검색 시간은 250밀리초에서 350밀리초로 늘었어요.`
- ko 3: `검색기마다 받을 후보 수, 재순위화할 후보 수, 가져올 개수는 평가 세트로 재 보고 골라요.`
- en 1: `With vector search alone, the padded slip-ons were number 5 on the number question and didn't make the cut. Keyword search found that chunk first through 30412, and merging the two lists by rank put it in the top 3.`
- en 2: `On the winter question, merged order pushed the padded slip-ons out. The reranker reordered the top 5, both questions reached 100%, and search time went from 250 ms to 350 ms.`
- en 3: `Choose the candidates per searcher, the number to rerank and the chunks to fetch by trying them on the eval set.`
- 콜아웃 `next`: 20강 10단계와 같은 형식으로 쓴다. `04의 다른 레슨은 아직 준비 중이에요. 다음 레슨은 05 도구와 에이전트의 "도구 쓰기"예요.` / `The other lessons in 04 are still being written. The next lesson is "Using tools" in 05, Tools and agents.` 제목은 `nextReadyLessonMeta({ id: 'hybrid-rerank', track: 'builder' })`에서 온다. 이때는 RAG 전체 흐름이 준비 중이라서 모든 과정에서 tool-use가 나왔다. 22강이 들어온 뒤로는 개발자 과정에서 `rag-end-to-end`가 나온다. 그래서 콜아웃은 `개발자 과정의 다음 레슨은 "RAG 전체 흐름" 레슨이에요.` / `On the Builders path, the next lesson is "RAG end to end."`이고, 다음 버튼은 개발자 과정에서만 "다음: RAG 전체 흐름"이다(설계 7-21).
- 개발자 노트: `실제 서비스에서는 검색기의 후보 수, 합칠 때의 가중치, 재순위화할 후보 수, 가져올 개수를 함께 정해요. 평가 세트의 재현율과 p95 검색 시간을 나란히 놓고 골라요.` 영어도 같은 뜻으로 쓴다.
- 달라진 점: `- 휴대폰 · 말풍선 · 목록 · 모델 · 패널, 휴대폰과 모델의 선`, `+ 표: 하이브리드 검색과 재순위화`, `~ 지표 칩: 모두 —`.

### 글 점검 메모

- "-는데"는 6단계 개발자 노트에 하나만 있다(한 레슨에 세 번까지).
- 의인화 정규식은 모델이나 챗봇을 주어로 한 "알아요", "판단", "생각", "이해" 같은 동사를 막는다. "재순위 모델이 … 읽어요", "매겨요"는 여기에 걸리지 않는다. 7단계 개발자 노트는 판단한다는 뜻으로 읽힐 수 있는 "가리다" 대신 "순서를 더 정확하게 매길 수 있지만"으로 쓴다.
- 9단계의 꺼 둔 요소는 "~는 것이에요" 같은 표현을 피해 "회색은 꺼 둔 요소이고"로 쓴다.
- 영어에는 "just"와 "simply"가 없고 줄표로 이은 문장도 없다. 의문문은 따옴표 안의 고객 질문뿐이다.
- "0%예요", "8.6점으로", "1위예요"처럼 수 바로 뒤에 바뀌는 조사가 오지 않게 쓴다. 테스트에서 20강의 정규식으로 확인하고, "30412", "p95", "0 ~ 1"은 예외로 둔다.

## 7. 단어(`docs/writing.md`에 새 7.23절로 더할 것)

| 쓰는 말 | 영어 | 쓰지 않는 말 | 비고 |
|---|---|---|---|
| 키워드 검색 | keyword search | 글자 검색, 어휘 검색, BM25(본문) | 2단계에서 소개한다. 열네 번째 레슨의 "출처 대조"처럼 글자를 비교하는 방식이라고 한 번 잇는다 |
| 검색기 | searcher | 검색 엔진, 리트리버 | 벡터 검색 · 키워드 검색을 돌리는 구성 요소(그림의 카드). 둘을 함께 부를 때 쓴다 |
| 후보 | candidates | | 검색기마다 내놓는 앞의 청크 4개. "후보 4개" |
| 하이브리드 검색 | hybrid search | | 4단계에서 소개한다. 레슨 제목의 앞부분 |
| 합치기 · 합친 목록 | merging · merged list(카드 Merge) | 융합, RRF(본문) | 순위로 매긴 점수를 더하는 일. RRF는 개발자 노트에만 쓴다 |
| 재순위화하다 · 재순위화한 목록 | rerank · reranked list | 재정렬 | 하는 일의 이름. 본문에서는 "순서를 다시 매기다"로 풀어 쓰기도 한다 |
| 재순위 모델 | reranker | 재순위기, 리랭커 | 재순위화를 하는 구성 요소의 이름. 답을 쓰는 모델 · 임베딩 모델과 늘 구별한다 |
| 점수 | score | | 키워드 검색의 점수(소수 한 자리) · 재순위 모델의 점수(0 ~ 1, 소수 두 자리). 벡터 검색은 늘 "거리"(7.22) |
| 켜 둔 요소 · 꺼 둔 요소 | parts on · parts that are off | 끈 | 직접 해 보기 이름. 꺼 둔 요소는 회색(`state:'dead'`) |
| 앞 n개 | top n | 상위 n개 | "앞 3개를 가져와요", "앞 5개만 재순위화해요" |
| 번호 질문 · 겨울 신발 질문 | the number question · the winter question | | 두 평가 질문의 화면 이름 |
| 평가 세트의 두 질문 평균 | average over the two questions in the eval set | | 8 · 9단계의 재현율 · 가져온 양. 나올 때마다 평균이라고 밝힌다 |
| 역색인 | inverted index | | 개발자 노트(2단계)에만 쓴다. 7.20 · 7.22의 "색인은 근사 검색의 구조에만"에 이 예외를 적는다 |
| 크로스 인코더 · 바이 인코더 | cross-encoder · bi-encoder | | 개발자 노트(7단계)에만 쓴다 |
| 열네 번째 · 열아홉 번째 레슨 · 지난 레슨 | the fourteenth · nineteenth lesson · the last lesson | N강, lesson N | 7.21과 같다 |

- 20강에서 이어 쓰는 말은 청크, 임베딩, 임베딩 모델, 질문 점, 거리, 재다, 가져오다, 가져올 개수(본문에 소문자 k 없음), 가져온 양, 재현율, 검색 시간("지연", "레이턴시"는 쓰지 않는다), 평가 세트, 필요한 청크다.
- "벡터"는 "벡터 검색"이라는 이름으로 쓰고, 홀로 쓰는 것은 줄 끝 라벨과 조작 값에서만 허용한다. 이때는 "벡터 검색"을 줄인 말이다(20강 규칙을 넓힌 것).
- 로마자는 본문과 콜아웃에 허용 목록(RAG · MCP · JSON · API · p95 …)만 쓸 수 있는데, 이 레슨의 본문에는 로마자가 없다. BM25, RRF, `top_n`, inverted index, cross-encoder는 개발자 노트에만 쓴다.
- recall@k는 재현율과 헷갈리므로 쓰지 않는다.

## 8. lib: `src/course/lib/hybrid.ts`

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
export const TERM_WEIGHT: Record<string, Partial<Record<TermId, number>>>   // 3절 표, 청크마다 정해진 가중치(질문과 상관없음)
export const keywordScore = ({ q, id }: { q: QId; id: string }): number    // 질문 단어의 가중치 합
export const RERANK_SCORE: Record<QId, Record<string, number>>    // 3절 표

export const vectorRanking = ({ q }: { q: QId }): string[]        // searchRegions(k 넉넉히, probes 2)의 id
export const keywordRanking = ({ q }: { q: QId }): string[]       // 점수 내림차순
export const candidatesOf = ({ q, searcher }: { q: QId; searcher: Searcher }): string[]  // 앞 POOL개

export type MergedRow = { id: string; score: number; ranks: Partial<Record<Searcher, number>> }
export const mergeLists = ({ lists }: { lists: Partial<Record<Searcher, string[]>> }): MergedRow[]
  // RRF, 내림차순. 목록이 하나면 그 순서 그대로(점수도 같은 식)
export const rerankTop = ({ q, ids, top }: { q: QId; ids: string[]; top: number }): string[]
  // 앞 top개만 RERANK_SCORE로 순서를 다시 매기고 나머지는 그대로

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
  final: string[]                   // 재순위화한 순서(끄면 merged 순서)
  was: Record<string, number>       // final의 id → merged 순위(1부터)
  fetched: string[]                 // 앞 FETCH개
  recall: number
  tokens: number
  ms: number
}
export const runPipeline = ({ q, parts, top = RERANK_TOP }: { q: QId; parts: Parts; top?: number }): Run
export const evalOf = ({ parts, top }: { parts: Parts; top?: number }): { byQ: Record<QId, Run>; recall: number; tokens: number; ms: number }
  // recall · tokens는 두 질문의 평균, ms는 질문과 상관없이 같은 값(테스트)
```

- 숫자 글자: 거리는 `distText`, 키워드 점수는 `toFixed(1)`, 재순위 점수는 `toFixed(2)`, 시간은 `msText`, 비율은 20강의 `pct`로 만든다.
- 레슨은 lib 값을 묶은 `LESSON_21`을 내보내고, 레슨 테스트에서 lib와 비교한다(20강 `LESSON_20`과 같은 방식).

## 9. 배치 위험과 엔진 일

### 배치 위험

1. **좁은 배치의 카드 다섯.** 8.2 예산표에서 고친 "하이브리드 검색" 줄은 검색기 카드 하나, 재순위기, 모델, 목록으로 294 · 326 · 356에서 0.64 · 0.72 · 0.64였다. 이 설계는 검색기 카드가 둘이고 합치기 카드가 더해져서 물체가 다섯이다. 맞춤이 0.5 아래로 내려가면 다음 순서로 해 본다. (가) 카드 자리를 좁혀 두 줄로 둔다. 위 줄에 검색기 둘을, 아래 줄에 합치기, 재순위 모델, 모델을 놓는다. (나) 목록의 `maxRows`를 좁은 배치에서 4로 줄인다. (다) 합치기 카드를 빼고 검색기 선이 재순위 모델(4 ~ 6단계는 모델)로 바로 가게 한다. 이때 합치기는 목록 제목 "합친 목록"으로 알린다(12절 7). 좁은 배치에서만 `only`로 카드를 빼는 방법은 쓰지 않는다. 배치마다 선이 달라야 하는데 선에는 `only`가 없기 때문이다.
2. **목록 줄 폭(넓은 배치 600 · 654).** 합친 줄에는 번호 20, `mark` 22, 이름("발볼 넓은 샌들" / "Wide dress shoes"), 라벨 둘([벡터][키워드] / [Vector][Keyword]), 값 "1위 · 3위" / "#1 · #3"이 들어간다. 7, 8단계에는 이름 앞에 "↑3" 칸까지 더해진다. 그래서 5 ~ 8단계는 `bars:false`로 둔다. 그래도 넘치면 넓은 배치에서도 영어 라벨을 `short`(Vec · Key)로 쓴다. 엔진은 넓은 배치에서 `short`를 쓰지 않으므로 라벨의 `text` 자체를 짧게 둔다(12절 10).
3. **좁은 배치 320 · 294의 목록.** 이름, 라벨, 값이 한 줄에 들어가지 못하면 엔진이 모든 줄을 두 층(42)으로 내린다. 5줄에 "외 1"과 선까지 더하면 높이가 약 250이다. 모델의 이름 라벨과 겹치면 `maxRows`를 좁은 배치에서 4로 줄인다.
4. **이름 라벨 겹침.** "재순위 모델"과 "모델"이 가까이 있으면 이름 라벨이 이웃 카드의 몸을 덮는다. 넓은 배치에서 재순위 카드와 모델 사이를 190 이상 벌린다(초안 (130, −10) → (320, 150)).
5. **답 말풍선(넓은 배치, 모델 오른쪽)과 목록(오른쪽 위).** 둘 다 오른쪽에 있다. 겹치면 20강처럼 목록을 [0.2, 0.3](왼쪽 위)으로 옮기고 범례를 아래로 내린다.
6. **9단계에서 꺼 둔 카드로 들어가는 선.** 합치기와 재순위 모델을 끈 값에서도 선이 그 카드에 닿는다. 받은 목록을 그대로 넘긴다는 뜻이다. 선의 끝이 그 카드이므로, "선이 자기 양 끝이 아닌 물건의 바닥을 지나지 않는다"는 배치 테스트에는 걸리지 않는다.
7. **흐름 묶음.** 7단계의 후보 ×6(toRerank)은 패킷 상한 안에 든다. 9단계에서 "벡터"만 켜면 키워드 묶음이 없어서 `after: ['vec', 'kw']`의 조건이 채워지지 않는다. 그래서 켠 묶음만 `after`에 넣는다(테스트: 모든 조작 값에서 burst가 count개를 다 낸다, design.md 8절의 흐름 테스트).

### 엔진 일(이번 설계에서는 바꾸지 않는다)

| # | 엔진에 없는 것 | 이 설계의 처리 | 엔진을 고친다면 |
|---|---|---|---|
| 1 | **한 단계에 조작이 하나뿐이다**(`Step.control`). 검색기 둘과 재순위 모델을 따로 켜는 토글 셋은 그릴 수 없다 | `choice` 하나에 조합 넷(12절 2) | `Control`에 `type: 'toggles'`(여러 칸, 값은 `Record<string, boolean>`)를 더하고 `ControlValue`를 넓히고, `StageFrame`에 `fieldset`과 알림을 더한다. 크기 M. 지금 다른 레슨에는 쓸 곳이 없다 |
| 2 | 한 목록에 선이 하나다(`cutAfter`). "앞 5개 재순위화"와 "앞 3개 가져옴"을 한 목록에 함께 그릴 수 없다 | 8단계 표와 본문에서 말한다 | `cuts?: { after; label }[]`. 크기 S |
| 3 | 한 장면에 목록 둘(검색기마다 하나)을 둔 예시가 없다(10.3) | 4단계는 목록 없이, 5단계부터 합친 목록 하나 + 줄 끝 라벨 | 없음 |
| 4 | "꺼 둔 요소"를 나타내는 상태가 따로 없다 | `state:'dead'`(회색) | 필요 없음 |
| 5 | 넓은 배치의 라벨은 늘 `text`다(`short`는 좁은 배치만) | 영어 라벨의 `text`를 짧게 둘 수 있다(위험 2) | 필요 없음 |
| 6 | 옮겨 가는 줄 수를 검사하지 않는다(10.3). 7단계는 넷이다 | 받아들임(12절 8) | 없음 |

## 10. 테스트(구현할 때 먼저 쓴다)

### `src/course/lib/hybrid.test.ts`

1. 벡터 후보: 번호 질문은 N1, N2, N3, J(D 없음, `rankOf` D = 5), 겨울 신발 질문은 A, C, D, B다. 20강 `searchRegions({ probes: 2 })`와 같다.
2. 키워드 순서: 번호 질문은 D · A · N1 · N2 · N3 · J · F, 겨울 신발 질문은 B · E · C · H · A · N1 · N2 · N3 · J · F · D다. 키워드 후보는 앞 4개다.
3. 키워드 점수의 설명: 점수 > 0 ⇔ `CHUNK_TERMS`와 `QUESTION_TERMS`가 겹친다. 점수는 질문 단어마다 `TERM_WEIGHT`(질문과 상관없는 가중치)를 더한 값이다. 30412를 가진 청크는 D 하나다. 가중치의 범위는 30412 > 겨울 > 발볼 넓- > 신발로 겹치지 않는다. A와 D에는 `winter`와 `shoes`가 없다.
4. 합치기: RRF 값(× 1,000, 소수 셋째)이 3절 표와 같다. 순서는 번호 질문이 N1 · N2 · D · A · N3 · J, 겨울 신발 질문이 B · C · A · E · D · H다. 라벨의 순위 글자는 `ranks`에서 온다.
5. 동점 없음: 두 질문 × 조합 여섯(직접 해 보기 넷 + 벡터 · 키워드에 각각 재순위화를 더한 둘)의 모든 합친 목록과 재순위화한 목록이 엄격한 내림차순이다.
6. 목록이 하나면 합치기는 그 순서 그대로다.
7. 재순위화: 앞 `top`개만 바뀌고 나머지는 그대로다. 점수는 0 ~ 1이고 서로 다르다. 두 질문 모두 필요한 청크가 다른 후보보다 높다. 모든 조합의 후보에 점수가 있다(빠진 키 없음).
8. `was`: 겨울 신발 질문은 A 3 · D 5 · C 2 · E 4 · B 1 · H 6, 번호 질문은 D 3 · N1 1 · N2 2 · A 4 · N3 5 · J 6이다. 옮긴 줄 수는 겨울 신발 질문 4, 번호 질문 3이다.
9. 조합 넷의 결과: 가져온 3개, 질문별 비율, 평균 50 · 50 · 75 · 100%, 평균 토큰 380 · 405 · 405 · 380, 시간 250 · 40 · 250 · 350.
10. 재순위 모델은 후보 밖의 청크를 올리지 못한다: 벡터 + 재순위화는 번호 질문 0%, 평균 50%이고, 키워드 + 재순위화는 겨울 신발 질문 0%, 평균 50%다.
11. 재순위화할 후보 3 · 5 · 6: 시간 310 · 350 · 370, 평균 비율 75 · 100 · 100%.
12. 시간: `VECTOR_MS`는 20강 `searchMs`와 같고 `msText`로 250이다. `KEYWORD_MS`는 40, 동시에 돌리면 max, 합치기는 0, 재순위화는 후보 × 20이다.
13. 토큰: 20강 `fetchedTokens`와 같다(380 · 430).
14. 평가 세트는 20강 `VECTOR_EVAL` 그대로다(번호 질문 D, 겨울 신발 질문 A · D).
15. 후보 수 `POOL`을 5로 두면 벡터 + 재순위화만으로 번호 질문을 찾는다. 4로 둔 이유(설계 2절)가 계속 맞는지 확인하는 테스트다.

### `src/course/lessons/hybrid-rerank.test.ts`

20강 테스트의 형식을 따른다.

- 숫자와 장면
  - 단계 라벨(1 problem · 2 technique · 3 problem · 4 setup · 5 technique · 6 problem · 7 solution · 8 tradeoff · 9 insight · 10 recap)과 목표 단계 2 · 3 · 5 · 7 · 8을 확인한다. `LESSON_21`이 lib와 같은지, 칩 값과 tone이 4절 표와 같은지 본다.
  - 9단계 조작 값 넷마다 칩, tone, 패널 세 줄, 꺼 둔 카드의 `state`, 선(켠 검색기만), 흐름 `after`, 알림을 확인한다.
  - 물체가 나오는 단계는 5절 표와 비교한다. 목록은 제목, 줄, 값 글자, 라벨, `numbered`, `cutAfter`, `mark`, `was`, `bars`, id 규칙을 본다. id는 6 → 7단계만 겹치고 1 → 2단계와 7 → 8단계는 겹치지 않는다.
  - 8, 9단계 표와 10단계 요약표의 값을 확인한다.
- 글
  - 1단계의 "5위"와 "1.7"이 20강 lib와 같다. 2단계에 "열네 번째 레슨의 출처 대조"가 있다. 3단계에 "5위와 11위"가 있다. 4단계에 250과 40(하나씩 차례로 돌리면 더 드는 시간)이 있다. 5단계에 "벡터 검색 1위, 키워드 검색 3위"가, 6단계에 50%가 있다. 7단계에 "3위에서 1위", "5위에서 2위", 120, 370이 있고, 8, 9단계에 "평균"이 있다.
  - 영어 본문의 수도 lib에서 온다. 10단계의 다음 레슨은 `nextReadyLessonMeta`에서 온다.
- 단어
  - "N강"과 "lesson N"이 없고 서수(열네 번째, 열아홉 번째, 지난 레슨)를 쓴다. 대조문과 수사 의문문이 없고(20강 정규식), 의인화와 쓰지 않는 말도 없다.
  - 한 개념은 한 이름으로 쓴다. 본문에 "지연", "레이턴시", "상위", "RRF", "BM25", 소문자 k가 없고, "벡터"는 "벡터 검색", 줄 끝 라벨, 조작 값에만 나온다.
  - 조사(20강 정규식, 30412 · p95 · "0 ~ 1" 예외), 로마자(`koLatinLeft`), 돈 없음(`moneyProblems`), 회사와 모델 이름 없음(`realNames`)을 확인한다. 개발자 노트는 모든 단계에 있다.
- 배치: 모든 단계와 조작 값 × 배치 폭 10 × 두 언어에서 맞춤 k ≥ 0.5와 겹침 0을 확인한다(배치 해시 `hybrid-rerank.txt`를 새로 만든다).

### 바뀌는 다른 테스트

- `vector-search.test.ts`: 9, 10단계 콜아웃과 다음 레슨.
- `lessons.test.ts`: vector-search는 개발자 과정에서 hybrid-rerank로, hybrid-rerank는 세 경우(개발자 과정, 누구나 과정, 과정을 고르지 않음) 모두 tool-use로 이어진다. 표 카드 허용 목록에 hybrid-rerank 둘을 더한다.
- `modules.test.ts`: 지금 목록.
- `App.test.tsx`: 20강의 과정별 마지막 버튼, 21강의 마지막 버튼, 첫 화면의 준비 중 20 → 19, "하이브리드 검색과 재순위화" 링크.

## 11. 다른 레슨과 문서에서 바뀌는 것(구현할 때)

| 곳 | 전 | 후 |
|---|---|---|
| `modules.ts` | hybrid-rerank 준비 중 | `ready: true, steps: 10` |
| `lessons/index.ts` | 없음 | `hybrid-rerank` 더함 |
| 20강 9단계 콜아웃 | `열네 번째 레슨의 글자 그대로 맞대기와 섞어 찾는 방법은 04의 "하이브리드 검색과 재순위화" 레슨에서 다뤄요(준비 중).` | `열네 번째 레슨의 출처 대조처럼 글자를 비교하는 검색을 벡터 검색과 함께 쓰는 방법은 개발자 과정의 다음 레슨 "하이브리드 검색과 재순위화"에서 다뤄요.` / `Mixing in the exact-text match from the fourteenth lesson is covered in the next lesson on the Builders path, "Hybrid search and reranking."` 제목은 `nextReadyLessonMeta({ id: 'vector-search', track: 'builder' })`에서 온다(19강 2 · 9단계와 같은 방식, `HYBRID` 상수를 바꾼다) |
| 20강 10단계 콜아웃 | `04의 다른 레슨은 아직 준비 중이에요. 다음 레슨은 05 …의 "도구 쓰기"예요.` | `개발자 과정의 다음 레슨은 "하이브리드 검색과 재순위화" 레슨이에요.` / `On the Builders path, the next lesson is "Hybrid search and reranking."`(19강 10단계와 같은 형식) |
| 20강 8단계 개발자 노트 | "많이 가져온 뒤 순서를 다시 매겨 앞의 몇 개만 넣는 방법도 있어요." | 그대로 둔다. 1 ~ 8단계에 "다음 레슨"을 두지 않는 19강 규칙에 맞춘 것이다(12절 11) |
| 20강 다음 버튼 | 모든 과정에서 "다음: 도구 쓰기" | 개발자 과정은 "다음: 하이브리드 검색과 재순위화" `#/hybrid-rerank/1`, 누구나 과정과 과정을 고르지 않은 경우는 "다음: 도구 쓰기" |
| 21강 다음 버튼 | — | 모든 과정에서 "다음: 도구 쓰기" |
| `docs/writing.md` | 7.22까지 | 7.22의 다음 레슨 문단, 새 7.23(7절 표), 7.20 · 7.22 "색인"에 역색인 예외 |
| `docs/design.md` | 7-20까지 | 7-20 다음 레슨 줄, 새 7-21 |
| `docs/builder-engine.md` 2절 | 하이브리드 검색 스케치(구현 전) | 구현한 장면(카드 다섯 · 목록 하나 · 조작 `choice` 넷 · 칩 셋). 10.3의 "목록 셋" 줄은 해결된 것으로 적는다 |
| `docs/lessons/20-vector-search.md` | 9절 표 | 다음 레슨 안내 줄 |

## 12. 열린 질문(권고와 함께)

| # | 질문 | 권고 |
|---|---|---|
| 1 | 칩에 조사 문서의 "상위 5개 적중 · 지연" 대신 20강의 **가져온 양 · 검색 시간 · 재현율**을 쓸까 | **쓴다.** "지연"은 7.22에서 쓰지 않기로 한 말이고 "검색 시간"으로 쓴다. "상위 n개 적중"은 가져온 3개 안에 필요한 청크가 든 비율이라 재현율과 같은 개념인데 이름이 둘이 된다. 가져온 양은 재순위화로 얻는 것(430 → 380, 더 가져오지 않고 맞힌다)을 보여 주므로 남긴다 |
| 2 | 조작을 토글 셋(엔진 일) 대신 `choice` 하나에 조합 넷(벡터 · 키워드 · 벡터 + 키워드 · 셋 다)으로 할까 | **넷으로 한다.** 엔진에는 토글 여럿을 두는 기능이 없고(9절 1), 조합을 여섯 개 두면 좁은 화면에서 버튼이 넘친다. 빠진 두 조합(벡터 + 재순위화 · 키워드 + 재순위화)의 결과는 7단계 개발자 노트와 lib 테스트에서 다룬다. 처음 값은 8단계에서 이어지도록 "셋 다"로 둔다 |
| 3 | 검색기마다 후보를 4개로 할까 | **4개로 한다.** 5개면 D(벡터 5위)가 벡터 후보에 들어서 "벡터 + 재순위화"만으로 번호 질문이 풀린다(lib 테스트 15). 실제로는 20 ~ 100개라는 것은 4단계 개발자 노트에서 말한다 |
| 4 | 재순위화할 후보를 7단계는 모두(6개, 370)로 하고, 8단계에서 앞 5개(350)로 고를까 | **그렇게 한다.** 조사 문서와 엔진 스케치의 "상위 5개만 재순위화"를 8단계의 장단점으로 보여 준다. 7단계부터 5개로 하면 8단계에서 할 일이 없다 |
| 5 | 하는 일의 이름을 "재순위화", 하는 쪽의 이름을 "재순위 모델"(reranker)로 할까 | **그렇게 한다.** "임베딩 모델"과 짝이 맞고, 엔진 예시의 "재순위기"보다 모델이라는 것이 드러난다 |
| 6 | 꺼 둔 요소를 `state:'dead'`(회색)와 `ghost`(점선) 가운데 무엇으로 그릴까 | **dead로 그린다.** ghost는 1 · 2강에서 "아직 나오지 않은 자리"라는 뜻으로 쓴다 |
| 7 | 합치기를 카드로 둘까 | **둔다**(조사 문서 그림 "두 검색기 → 합침 → 재순위기"). 좁은 배치의 맞춤이 0.5 아래면 카드를 빼고 목록 제목으로 알린다(9절 위험 1 다) |
| 8 | 7단계에서 옮겨 가는 줄이 넷이다(A ↑2 · D ↑3 · C ↓1 · B ↓4). 엔진 권고는 셋까지인데 괜찮을까 | **넷을 받아들인다.** 셋으로 줄이려면 재순위 점수에서 털 안감 부츠(발볼 보통)를 패딩 슬립온(발볼 넓음)보다 높여야 해서 틀린 판단을 보여 주는 예시가 된다. 화살표 글자가 단계 끝까지 남으므로 움직임을 놓쳐도 읽을 수 있다 |
| 9 | 9단계 칩을 평가 세트 평균으로 둘까(번호 질문만 재면 "키워드만"이 100%로 셋 다와 같아 보인다) | **평균으로 둔다.** 본문과 패널에서 "두 질문 평균"이라고 밝히고, 패널에는 두 질문을 나눠 적는다. 20강 4단계 개발자 노트의 "평균"과 잇는다 |
| 10 | 키워드 점수와 재순위 점수를 BM25 식으로 계산할까, 예시 표로 둘까 | **예시 표로 둔다**(20강의 점 자리처럼). 계산식으로 맞추면 동점이 생기고 단어 빈도 표가 하나 더 는다. 대신 "설명할 수 있는 순서"인지 테스트로 확인한다(10절 lib 3 · 7) |
| 11 | 20강 8단계 개발자 노트에 다음 레슨 안내를 더할까 | **더하지 않는다.** 1 ~ 8단계에 "다음 레슨"을 두지 않는 19강 규칙(7.21)에 맞춘다. 9 · 10단계 콜아웃만 바꾼다 |
| 12 | 키워드 검색 시간 40밀리초를 질문마다 다르게(단어 목록의 길이) 둘까 | **하나로 둔다.** 본문에서 "질문 단어가 든 청크 4만 개쯤"으로 한 번 말하고, 질문마다 다르다는 것은 2단계 개발자 노트에서 말한다 |
| 13 | 넓은 배치에서도 영어 라벨을 "Vec" · "Key"로 줄일까 | **먼저 "Vector" · "Keyword"로 재 보고**, 600에서 넘치면 줄인다(9절 위험 2) |
| 14 | 4단계에 목록을 둘까(검색기마다 후보 4개씩 목록 둘) | **두지 않는다.** 한 장면에 목록 둘을 둔 예시가 없고(엔진 10.3) 좁은 배치의 맞춤이 깨진다. 5단계 합친 줄의 라벨과 "1위 · 3위"로 두 후보 목록을 함께 보여 준다 |

## 13. 2차 검토 반영과 구현에서 정한 것(2026-12-16)

### 13-1. 결정

12절의 권고 14개를 모두 그대로 받아들였다. 조작은 `choice` 하나(벡터 검색 · 키워드 검색 · 벡터 + 키워드 · 셋 다, 처음 값 셋 다)이고, 후보는 검색기마다 4개다. 재순위화하는 후보는 7단계에서 6개 모두, 8단계 표에서 3개, 5개, 6개, 9단계 조작에서 앞 5개다. 20강 9, 10단계 콜아웃은 11절에 적은 대로 이 레슨을 가리킨다.

### 13-2. 검토에서 고친 것

| # | 고친 것 | 어디 |
|---|---|---|
| 반드시 1 | 키워드 점수는 질문 단어마다 청크의 가중치(`TERM_WEIGHT`)를 더한 값이고, 가중치는 질문과 상관없다. 겨울 신발 질문의 후보 B · E · C · H와 합친 목록의 순서는 그대로이고, 3단계의 밀린 순위가 A 5위 · D 11위로 바뀌었다 | 3절 표, lib 테스트 "질문과 상관없는 가중치의 합" |
| 반드시 2 | 본문에 "벡터"만 홀로 쓰지 않는다. "벡터 검색 1위", "벡터 검색만 켜면"처럼 쓴다. 홀로 쓰는 "벡터"는 줄 끝 라벨 · 조작 값 · 표 머리("벡터" · "벡터 + 키워드")에만 둔다 | 레슨 테스트에서 본문 · 콜아웃 · 개발자 노트를 확인한다 |
| 반드시 3 | 4단계 개발자 노트에 한 문장을 더했다: 청크 200만 개의 오픈마켓에는 발볼 넓은 청크가 수천 개라서 패딩 슬립온은 앞 100개에도 들기 어렵고, 지도 점이 47개뿐인 이 예시에서 5위다 | 4단계 개발자 노트, 테스트 |
| 4 | 4단계 흐름은 합치기 카드에서 멈추고(모델로 가는 청크 없음), 칩은 모두 "—"다 | 4단계 |
| 5 | 3단계 검색 시간 칩의 tone은 good이다(40, 2단계와 같다) | 4절 표 |
| 6 · 7 | 8단계 그림은 겨울 신발 질문을 앞 3개만 재순위화한 목록(A · C · B, D는 후보 밖 "—")이고, 칩은 두 질문 평균(405 · 310 · 75%)이다. 본문에서 평균이라고 밝힌다 | 4 · 5절 표 |
| 8 | "번호 질문"은 1단계, "겨울 신발 질문"은 3단계에서 "…이라고 부를게요"로 소개한다. 9단계 패널 줄과 목록 제목 앞(13-3)에도 같은 이름을 쓴다 | 글 |
| 9 | 합치기의 값이 키워드 점수, 재순위 점수와 헷갈리지 않도록 이때는 "점수" 대신 "몫"이라고 불렀다. 지금 레슨은 "몫"을 쓰지 않고 "순위가 높은 청크에 점수를 더 많이 주고, 두 목록에서 받은 점수를 더해요"로 풀어 쓴다. "합친 점수" 같은 이름은 그때나 지금이나 만들지 않는다 | writing.md 7.23, 테스트("합친 점수"와 "몫"이 없다) |
| 10 | 합친 줄의 라벨에 순위를 함께 적는다("벡터 4" · "키워드 1", 좁게 "벡4" · "키1", 영어 "Vector 4" · "V4"). 값 칸에는 순위 대신 그 청크가 든 목록 수 "×2" · "×1"을 적는다 | 5절 목록 표 |
| 11 · 12 | 영어에서 처리 단계를 "step"으로 부르지 않는다("at the merge card"). 8단계 영어 2를 "Averaged over the two questions …, reranking only the top 3 gives 75% recall."로 바꿨다 | 테스트(검색 · 합치기 · 재순위 단어 뒤의 step) |
| 13 | 2단계 "열네 번째 레슨의 출처 대조처럼 글자를 비교하는 방식이에요" | 글 |
| 14 | 9단계 "합치기는 검색기를 둘 다 켰을 때 켜져요" | 글 |
| 15 · 16 | 6단계의 한 문장짜리 문단을 앞 문단에 합치고, 7단계에서 되풀이한 말("5위" · "함께 읽")을 덜어 냈다 | 글 |
| 17 | 9단계 `toRerank` 묶음 수: 벡터만 4 · 키워드만 4 · 벡터 + 키워드 6(재순위화하지 않고 그대로 넘김) · 셋 다 5. 켠 검색기의 묶음만 넣는다 | `comboFlowCounts`, 테스트 |
| 18 | 8 · 9단계의 가져온 양 칩은 두 질문 평균(405)이다. 7.21에서 정한 "실제 합"의 예외다 | writing.md 7.23 |
| 19 | 2단계 개발자 노트에 "상품", "번호"처럼 거의 모든 청크에 나오는 단어는 점수가 0에 가깝다는 설명(불용어)을 한 줄 더했다 | 글 |
| 20 | 꺼 둔 카드(`state:'dead'`)의 이름 라벨 · 아이콘 대비 테스트 | `src/styles/contrast.test.ts` |

### 13-3. 배치(구현에서 정함)

맞춤을 지키려고 1차 초안의 장면에서 바꾼 것을 적는다. 엔진은 고치지 않았다.

- **질문 말풍선을 뺐다.** 넓은 배치 600과 654에는 질문 말풍선, 답 말풍선, 카드 다섯, 목록을 함께 둘 자리가 없었다(모든 자리에서 맞춤 0.5 미달). 대신 **목록 제목 앞에 질문 이름**을 둔다. 제목은 "번호 질문 · 벡터 검색", "번호 질문 · 키워드 검색", "겨울 신발 질문 · 키워드 검색", "번호 질문 · 합친 목록", "겨울 신발 질문 · 합친 목록", "겨울 신발 질문 · 재순위화한 목록", "겨울 신발 질문 · 앞 3개만 재순위화"다(영어는 "Number question · vector search" 형식). 목록은 좁은 배치에도 있으므로 두 배치 모두에서 어느 질문인지 보인다. 제목이 길어져서 처음에 붙였던 "· 가까운 순서"와 "· 점수 순"은 뺐다(값의 뜻은 본문에서 말한다). 목록이 없는 4단계는 본문에서 질문을 밝힌다. 질문 글 자체는 본문에 굵은 따옴표로 적는다.
- **선 이름 대신 목록 제목을 쓴 이유**: 처음에는 `ask` 선에 질문 이름을 달았는데, 브라우저에서 보니 넓은 배치의 어느 크기에서도 그려지지 않았다. 휴대폰과 모델 사이에 질문 선과 답 선(`write`)이 나란히 지나서 이름이 들어갈 자리가 없고, 엔진은 자리가 없으면 알리지 않고 이름을 뺀다(`labelSnug`를 써도 같다). 휴대폰의 이름 라벨("고객 · 번호 질문")에 적어 보니 라벨이 넓어져서 질문 선과 벡터 검색 카드를 덮었다. 테스트에서 `ask`에 이름이 없는지 확인한다.
- **넓은 배치는 두 줄이다.** 아래 줄은 휴대폰(−520, 80) → 벡터 검색(−200, 200) · 키워드 검색(200, −200) → 합치기(0, 0), 위 줄은 모델(−360, −160) ← 재순위 모델(−120, −320)이다. 목록, 패널, 범례는 왼쪽 위 [0.2, 0.15] · [0.2, 0.3]에, 답 말풍선은 오른쪽 위 [9.9, 0.15]에 폭 200으로 둔다.
- **선(넓은 배치)**: 화살촉은 늘 받는 카드의 앞면(아래쪽, 오른쪽)에 닿고, 이름 라벨 밑을 비스듬히 지나지 않도록 면 가운데로 곧게 들어간다. `toRerank`는 합치기의 왼쪽 면에서 나가 (−80, 0)에서 꺾인 뒤 재순위 모델의 아래 면 0.6으로 들어간다. `rerankOut`은 두 선의 끝점이 닿지 않도록 재순위 모델 아래 면 0.1에서 나가 모델의 오른쪽 면으로 들어간다. `vecDirect`(1단계)는 벡터 검색의 오른쪽 면에서 나가 앞으로 돌아(꺾임 (−60, 200) · (−60, −160)) 모델의 오른쪽 면 가운데로 −x 축을 따라 들어간다. 처음에는 모델 아래 면 0.85로 들어갔는데, 선이 모델의 이름 라벨에서 4px 떨어져 있어 패킷이 라벨 모서리를 지났다(13-4). 지금은 라벨에서 16.8 ~ 26px 떨어져 있고, 질문 선과 같은 거리다.
- **좁은 배치에는 모델, 휴대폰, 말풍선이 없다**(`only: 'wide'`, 20강과 같다). 합치기(0, 0)를 가운데에 두고, 키워드 검색(0, 320)의 선은 앞(+y)에서 곧게, 재순위 모델(−290, 0)의 선은 −x로 곧게 잇는다. 벡터 검색(−220, 20)은 왼쪽 뒤에서 다리 선(`over` 18, 지붕 모서리 0.95 · 0.1에서 떠남)으로 잇는다. 떠나는 쪽 모서리에서 시작하지 않으면 선이 자기 카드의 옆면을 가로지른다.
- **좁은 배치에서 단계마다 뺀 카드**: 7, 8, 10단계는 검색기 둘을 빼고 합치기 → 재순위 모델만 둔다. 9단계는 검색기를 켜고 끄는 단계라 검색기를 남기고 재순위 모델을 뺀다. 좁은 무대 294에는 카드 넷과 선을 함께 둘 자리가 없었다. 벡터 검색과 재순위 모델은 좁은 배치에서 같은 자리를 쓰고 한 단계에 함께 나오지 않는다. 좁은 화면에서 빠진 내용은 본문, 목록, 패널로 알린다(builder-engine 12절 3의 판단과 같다).
- **재순위화한 목록에서는 줄 끝 라벨을 뗐다**(7, 8단계). 라벨 둘, `was` 화살표, 값이 600에서 한 줄에 들어가지 못했다. 어느 검색기에서 왔는지는 5, 6단계의 합친 목록에서 볼 수 있다.
- 맞춤(k): 넓은 950 0.62 · 822 0.52 · 662 · 654 · 600 0.50, 좁은 584 · 398 · 356 · 326 0.62 · 294 0.54. 배치 해시 `src/test/__layout__/hybrid-rerank.txt`.

### 13-4. 3차 검토(구현 검토) 반영

| # | 고친 것 |
|---|---|
| 1 | 9단계 패널에 넷째 줄 "재순위 모델 · 켜짐 / 꺼짐"("Reranker · on / off")을 더했다. 좁은 배치에는 재순위 모델 카드가 없어 "벡터 + 키워드"와 "셋 다"가 같아 보였다. 모든 값에 넷째 줄이 있는지, 패널이 두 배치에 모두 있는지 테스트로 확인한다 |
| 2 | `hybrid-rerank.ts`의 "자리" 주석을 13-3과 맞췄다 |
| 3 | 9단계 표 머리를 "번호 질문(재현율)" · "겨울 신발 질문(재현율)" / "Number question (recall)" · "Winter question (recall)"로 했다 |
| 4 | 7단계 "네 칸 내려갔어요"를 합친 순위(1)와 재순위화한 순위(5)의 차로 테스트한다 |
| 5 | 7단계 첫 문단 끝을 "벡터 검색에서는 임베딩 모델이 질문과 청크를 따로 읽어 임베딩으로 바꿨어요."로 했다 |
| 6 | lib 주석에 두 가지를 적었다. "신발"은 신발 글에 흔하지만 "상품", "번호"보다는 드물다. 키워드 검색 40밀리초는 두 질문에 똑같이 쓰는 예시다 |
| 7 | 1단계 `vecDirect`를 모델 오른쪽 면으로 옮겼다(13-3) |
| 8 | **8단계에는 직접 해 보기를 두지 않는다.** 그림은 겨울 신발 질문의 앞 3개만 재순위화한 목록에 고정한다. 후보를 줄였을 때 잃는 것(패딩 슬립온이 후보 밖)이 그림에 남아야 하기 때문이다. 3 · 5 · 6의 시간과 재현율은 설명 칸의 표에서 나란히 보여 준다. 조작을 두면 5와 6에서 그림이 7단계와 같아진다. 직접 해 보기는 9단계에만 둔다 |
| 9 | 조작 이름은 "켜 둔 요소" / "Parts on"이다 |
| 10 | p95를 처음 쓰는 곳에 풀이를 붙였다: 이 레슨 8단계 개발자 노트 "p95(100번 가운데 95번이 이 안에 끝나는 시간)", 20강 1단계 개발자 노트 "p50 · p95(100번 가운데 50번 · 95번이 이 안에 끝나는 시간)" |
| 11 | 테스트 이름(4단계 개발자 노트)을 고쳤다. lib 테스트에는 스노 부츠와 패딩 슬립온이 겨울 신발 질문과 단어 하나(발볼 넓-)만 함께 가진다는 확인을 더했다 |
| 12 | 8단계 개발자 노트에 "여러 후보를 한 번에 묶어 읽게 하면 빨라지지만, 그래도 후보가 많을수록 시간은 늘어요. 그래서 이 레슨에서는 후보 하나에 20밀리초로 계산했어요."를 더했다 |
| 13 | 1절 목표 5의 "점수"를 "몫"으로 바꿨다. 지금은 다시 "점수를 매기고 더해서"로 쓴다(13-2의 9) |
