# AI 한 걸음씩 (ai-step-by-step)

그림으로 배우는 AI 강의입니다. 레슨 하나가 그림 한 장이고, 단계를 넘길 때마다 그림이 조금씩 바뀝니다. 옆의 글은 방금 바뀐 부분만 설명합니다.

**사이트:** https://guksu.github.io/ai-step-by-step/ (한국어·English)

![레슨 "질문이 답이 되기까지" 5단계: 모델이 다음 토큰 후보 가운데 하나를 고르는 장면](docs/assets/lesson-question-journey.ko.jpg)

## 무엇을 배우나

온라인 쇼핑몰의 고객센터 챗봇 하나를 예로 삼아 처음부터 끝까지 따라갑니다. "운동화 환불 며칠까지 돼요?"라는 질문에 답이 나오기까지 어떤 일이 일어나는지, 답이 왜 늦게 시작하는지, 대화가 길어지면 왜 앞 내용을 잊는지, 없는 쿠폰을 왜 있다고 하는지를 그림으로 봅니다.

- 9개 모듈, 40개 레슨이고 과정은 둘입니다.
  - **누구나**(18개 레슨): AI를 쓰는 사람을 위한 과정입니다. 본문에 코드나 영어 약어가 나오지 않습니다.
  - **개발자**(40개 레슨 전부): 누구나 과정에 개발자 레슨 22개를 더한 과정입니다. 누구나 레슨에도 접어 둔 "개발자 노트" 상자에 개발자용 설명이 있습니다.
- 대부분의 레슨에 값을 직접 바꿔 볼 수 있는 곳이 하나씩 있습니다(답 길이, 컨텍스트 창 크기, 무작위성, 층 수 등). 값을 바꾸면 그림과 숫자가 함께 바뀝니다.
- 그림에 나오는 숫자는 설명을 위한 예시입니다. 특정 모델의 이름이나 실제 가격은 쓰지 않습니다.

## 레슨 목록

40개 레슨을 모두 볼 수 있습니다.

| 모듈 | 레슨 |
|---|---|
| 01 기초 | 질문이 답이 되기까지 · 토큰과 기억의 한계 · 왜 매번 답이 다른가 · 왜 지어내는가 |
| 02 모델 내부 | 단어가 숫자가 되는 법 · 문맥을 읽는 법 · 층을 쌓으면 · 어디서 배웠나 |
| 03 프롬프트 잘 쓰기 | 모델이 받는 글의 구조 · 구체적으로 말하기 · 예시로 가르치기 · 생각할 시간 주기 · 긴 자료 다루기 · 답 확인하기 |
| 04 검색과 지식 | 문서 쪼개기 · 벡터 검색 · 하이브리드 검색과 재순위화 · RAG 전체 흐름 |
| 05 도구와 에이전트 | 도구 쓰기 · 에이전트란 · 구조화 출력 · MCP · 기억과 압축 · 위임과 일시 중지 |
| 06 평가 | 평가 세트 만들기 · 채점 방법 · 회귀와 실패 분석 |
| 07 운영 | 어림 계산 · 스트리밍 · 프롬프트 캐시 · 모델 고르기 · 한도·재시도·모니터링 |
| 08 안전 | 무엇을 넣으면 안 되나 · 어디까지 맡길까 · 프롬프트 인젝션 · 가드레일과 권한 |
| 09 시스템 설계 | 요구 사항에서 설계로 · 고객 응대 챗봇 설계 · 문서 질의응답 설계 · 코딩 에이전트 설계 |

레슨마다 무엇을 다루는지는 [조사와 커리큘럼](docs/research/2026-11-30-reference-and-curriculum.md)에 정리해 두었습니다.

## 어떻게 만들었나

- **레슨은 코드가 아니라 데이터입니다.** 단계마다 장면(그림에 놓이는 요소와 그 사이의 연결, 흐름)을 통째로 적어 두면, 엔진이 앞 장면과 비교해서 새로 생긴 것, 바뀐 것, 사라진 것만 움직입니다. 그래서 레슨을 추가할 때 엔진 코드는 고치지 않습니다.
- **그림은 모두 인라인 SVG입니다.** 아이소메트릭 좌표 위에 상자, 토큰 띠, 막대, 패널, 단어 지도 같은 요소를 배치합니다. 레슨에는 이미지나 GIF 파일이 없고, 같은 장면 데이터로 밝은 테마와 어두운 테마, 한국어와 영어 화면을 모두 그립니다.
- **한 레슨의 그림은 배율이 같습니다.** 화면 폭마다 레슨의 모든 단계가 들어가는 배율을 한 번 정해서, 단계를 넘겨도 그림이 커졌다 작아졌다 하지 않습니다.
- **글쓰기 규칙을 정해 두었습니다.** 개념 하나에는 이름 하나만 쓰고, 쓰지 않는 표현과 문장을 잇는 방법을 [docs/writing.md](docs/writing.md)에 적었습니다. 영어 칸에 한글이 남는 것처럼 기계적으로 확인할 수 있는 규칙은 테스트로 검사합니다.
- **이렇게 확인합니다.** 배치, 장면 비교, 주소, 진도, 레슨 데이터를 단위 테스트로 검사합니다. 레슨마다 화면 폭 8가지, 두 언어, 두 테마로 브라우저 화면을 캡처해서 확인하고, 접근성 검사(axe) 위반이 없는지, 키보드로 조작할 수 있는지, 동작 줄이기 설정을 지키는지 봅니다. 레슨을 추가할 때는 기존 레슨의 화면이 픽셀 단위로 그대로인지도 비교합니다.

사용한 기술은 Vite, React, TypeScript(strict), Vitest, ESLint이고 브라우저 확인에는 Playwright를 씁니다. 서버 없이 정적 사이트로 GitHub Pages에 배포합니다.

| 문서 | 내용 |
|---|---|
| [docs/design.md](docs/design.md) | 설계 기준 문서. 화면, 장면 형식, 그림 요소 표, 레슨별 결정 |
| [docs/lessons/](docs/lessons/) | 레슨별 명세(단계, 숫자, 글) |
| [docs/writing.md](docs/writing.md) | 레슨 글쓰기 안내 |
| [AGENTS.md](AGENTS.md) | 이 저장소에서 작업하는 코딩 에이전트용 지침 |

## 실행

```bash
npm ci
npm run dev      # http://localhost:5173/ai-step-by-step/
npm test
npm run build
```

## 참고한 자료와 라이선스

그림 한 장이 단계마다 바뀌는 학습 형식은 Dilum Sanjaya의 [System Design: an interactive course](https://designed-to-scale.vercel.app/)를 참고했습니다. 코드와 글, 그림은 모두 새로 만들었습니다.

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
- The format is inspired by [System Design: an interactive course](https://designed-to-scale.vercel.app/) by Dilum Sanjaya. All code, text and pictures here are original.
- License: code under [MIT](LICENSE), lesson content under [CC BY-NC 4.0](LICENSE-CONTENT.md).
