# ai-step-by-step — 작업 지침

그림으로 배우는 AI 강의 사이트다. 레슨 하나가 그림 한 장이고 단계마다 조금씩 바뀐다.

## 먼저 읽을 것

- `docs/design.md` — 무엇을 어떻게 만드는지(설계의 단일 출처)
- `docs/research/2026-11-30-reference-and-curriculum.md` — 레퍼런스 분석, 40레슨 커리큘럼, "누구나" 레슨의 내용 규칙
- `docs/writing.md` — 레슨 글쓰기 안내(말투, 문장과 문단의 이어짐, 쓰지 않는 말, 개념마다 하나로 정한 이름). 레슨 글을 쓰거나 고칠 때 먼저 읽는다

## 명령

```bash
npm ci
npm run dev      # http://localhost:5173/ai-step-by-step/
npm run build    # tsc -b && vite build
npm run lint
npm test         # vitest run
```

## 규칙

1. 레슨은 데이터다(`src/course/lessons/`). 레슨을 더할 때 엔진 코드를 고치지 않는 것이 기본이다. 새 부품이 필요하면 `src/engine/entities/`에 더하고 설계 문서의 부품 표에 적는다.
2. 글은 한국어·영어 두 벌이다. 영어 칸에 한글이 남으면 테스트가 막는다.
3. "누구나" 레슨의 본문에는 코드·API 이름·영어 약어를 쓰지 않는다. 개발자용 내용은 `forBuilders`에 둔다.
4. 숫자는 견본만 쓴다. 특정 모델 이름·실제 가격은 넣지 않는다. 만드는 사람 레슨은 정수 견본 달러를 쓸 수 있다(두 언어 같은 수, `docs/writing.md` 7.20).
5. 애니메이션은 `transform`·`opacity`만. `prefers-reduced-motion`을 지킨다.
6. 그림은 인라인 SVG다. 레슨용 이미지·GIF 파일을 더하지 않는다.
7. 로직(패킷·장면 비교·배치·주소·진도)은 테스트를 먼저 쓴다.
8. 화살표 함수, 인자가 둘 이상이면 이름 붙인 객체 `({ a, b })`, TypeScript strict, 주석은 한국어로 "왜"를 적는다.
9. 레퍼런스 사이트(designed-to-scale)의 코드·문구·그림 생김새를 가져오지 않는다. 방법만 빌린다.
10. 커밋 메시지·PR 본문에 AI 작성 표기를 넣지 않는다. 브랜치는 `feature/…`·`fix/…`.
