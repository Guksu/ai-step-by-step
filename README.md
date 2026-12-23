# AI 한 걸음씩 (ai-step-by-step)

그림으로 배우는 AI 강의다. 레슨 하나가 그림 한 장이고, 단계를 넘길 때마다 그림이 조금씩 바뀐다. 오른쪽 글은 방금 무엇이 바뀌었는지만 설명한다.

**사이트:** https://guksu.github.io/ai-step-by-step/ (한국어·English)

![질문 하나의 여행 5단계 — 모델이 다음 조각 후보 가운데 하나를 고르는 장면](docs/assets/lesson-question-journey.ko.jpg)

## 무엇을 배우나

온라인 쇼핑몰의 고객센터 챗봇 하나를 따라가며 배운다. "운동화 환불 며칠까지 돼요?"라는 질문이 답이 되기까지, 답이 왜 늦게 시작하는지, 대화가 길어지면 왜 앞 내용을 잊는지, 없는 쿠폰을 왜 있다고 하는지를 그림으로 본다.

- 9모듈 40레슨이다. 길은 두 가지다.
  - **누구나**(18레슨): AI를 쓰는 사람. 본문에 코드·영어 약어가 없다.
  - **만드는 사람**(40레슨 전부): 누구나 레슨에 개발자 레슨 22개를 더한다. 누구나 레슨 안에서는 접힌 상자 "만드는 사람에게"에 개발자용 내용이 있다.
- 대부분의 레슨에 직접 만져 보는 조작이 한 곳 있다(답 길이, 창 크기, 무작위 정도, 층 수 등). 값을 바꾸면 그림과 숫자가 함께 바뀐다.
- 그림의 숫자는 설명용 견본이다. 특정 모델 이름이나 가격은 쓰지 않는다.

## 진행 상황

| 모듈 | 레슨 | 상태 |
|---|---|---|
| 01 기초 | 질문 하나의 여행 · 토큰과 기억의 한계 · 왜 매번 답이 다른가 · 왜 지어내는가 | 완료 |
| 02 모델 안쪽 | 낱말이 숫자가 되는 법 · 앞뒤를 보는 법 · 층을 쌓으면 · 어디서 배웠나 | 완료 |
| 03 잘 시키기 | 모델이 받는 글의 구조 · 구체적으로 말하기 · 예시로 가르치기 · 생각할 자리 주기 · 긴 자료 다루기 · 답 확인하기 | 완료 |
| 04 검색과 지식 | 문서 쪼개기 · 벡터 검색 · 섞어 찾고 다시 줄 세우기 · RAG 한 바퀴 | 완료 |
| 05 도구와 에이전트 | 도구 쓰기 · 에이전트란 · 구조화 출력 · MCP · 기억과 압축 · 나눠 맡기기와 멈춤 | 완료 |
| 06 평가 | 평가 세트 만들기 · 채점 방법 · 회귀와 실패 읽기 | 완료 |
| 07 운영 | 냅킨 계산 · 스트리밍 · 프롬프트 캐시 · 모델 고르기 · 한도·재시도·관측 | 완료 |
| 08 안전 | 무엇을 넣으면 안 되나 · 어디까지 맡길까 · 프롬프트 인젝션 · 가드레일과 권한 | 완료 |
| 09 시스템 설계 | 요구에서 설계로 · 고객 응대 챗봇 설계 · 문서 질의응답 설계 · 코딩 에이전트 설계 | 완료 |

40레슨이 모두 공개되어 있다. 전체 목록은 [조사와 커리큘럼](docs/research/2026-11-30-reference-and-curriculum.md)에 있다.

## 어떻게 만들었나

- **레슨은 데이터다.** 단계마다 장면(부품·연결·흐름)을 통째로 적으면, 엔진이 앞 장면과 비교해 무엇이 생기고 바뀌고 사라졌는지 계산하고 그 차이만 움직인다. 레슨을 더할 때 엔진 코드는 고치지 않는다.
- **그림은 전부 인라인 SVG다.** 아이소메트릭 좌표계 위에 부품(상자, 조각 띠, 막대, 패널, 낱말 지도, 낱말 줄 등)을 놓는다. 레슨에는 이미지·GIF 파일이 없다. 밝은·어두운 화면과 두 언어를 같은 장면 데이터로 그린다.
- **화면 폭마다 한 번 맞춘다.** 레슨 하나의 모든 단계를 같은 배율로 그려, 단계를 넘겨도 그림이 커졌다 작아졌다 하지 않는다.
- **글쓰기 규칙이 있다.** 개념마다 이름을 하나로 정하고, 쓰지 않는 말과 문장 이음 규칙을 [docs/writing.md](docs/writing.md)에 둔다. 일부 규칙(영어 칸의 한글, 계산된 숫자 뒤 조사 등)은 테스트가 막는다.
- **확인 방법:** 단위 테스트(배치·장면 비교·패킷·주소·진도·레슨 데이터). 레슨마다 화면 폭 8가지 × 두 언어 × 밝은·어두운 화면을 브라우저로 캡처해 보고, 접근성 검사(axe) 위반 0, 키보드 조작, 동작 줄이기 설정을 확인한다. 새 레슨을 더할 때는 앞 레슨의 화면이 픽셀 단위로 그대로인지 본다.

기술: Vite · React · TypeScript(strict) · Vitest · ESLint, 브라우저 확인은 Playwright. 서버 없이 정적 사이트로 GitHub Pages에 올라간다.

| 문서 | 내용 |
|---|---|
| [docs/design.md](docs/design.md) | 설계의 단일 출처 — 화면, 장면 형식, 부품 표, 레슨별 결정 |
| [docs/lessons/](docs/lessons/) | 레슨마다의 명세(단계, 숫자, 글) |
| [docs/writing.md](docs/writing.md) | 레슨 글쓰기 안내 |
| [AGENTS.md](AGENTS.md) | 이 저장소에서 일하는 코딩 에이전트를 위한 작업 지침 |

## 실행

```bash
npm ci
npm run dev      # http://localhost:5173/ai-step-by-step/
npm test
npm run build
```

## 영감과 라이선스

학습 방법(그림 한 장이 단계마다 바뀌는 형식)은 [System Design — an interactive course](https://designed-to-scale.vercel.app/)(Dilum Sanjaya)에서 영감을 받았다. 코드, 글, 그림은 모두 새로 만들었다.

- 소스 코드: [MIT](LICENSE)
- 레슨 콘텐츠(레슨의 글과 장면, `docs/`의 문서와 이미지): [CC BY-NC 4.0](LICENSE-CONTENT.md)

---

## English

**AI, Step by Step** is a visual course on how AI language models work. Each lesson is a single picture that changes a little with every step, and the text beside it explains only what just changed.

**Site:** https://guksu.github.io/ai-step-by-step/ (Korean and English)

![Lesson "How it reads the words around a word", step 4: links of different strength from "them" to the earlier words](docs/assets/lesson-looking-around.en.jpg)

- The whole course follows one example: the customer-support chatbot of an online shop.
- 9 modules and 40 lessons, with two tracks: **Everyone** (18 lessons, no code or jargon) and **Builders** (all 40).
- Most lessons have one control to play with, such as answer length, window size or randomness. The picture and the numbers update together.
- Numbers in the pictures are illustrative samples, not tied to any real model or price.
- Status: all 40 lessons are live.
- How it's built: lessons are data. Each step describes a whole scene, and an engine diffs it against the previous step and animates only the changes. All pictures are inline SVG on an isometric grid. Every lesson is checked at 8 screen widths, in both languages and both color themes, with zero axe violations.
- Inspired by [System Design — an interactive course](https://designed-to-scale.vercel.app/) by Dilum Sanjaya. All code, text and pictures here are original.
- License: code under [MIT](LICENSE), lesson content under [CC BY-NC 4.0](LICENSE-CONTENT.md).
