// 모은 뉴스를 기억해 두는 곳. 서버가 켜져 있는 동안만 남습니다.

// 모든 뉴스와 영상(id로 찾기)
export const newsById = new Map();

// RSS가 본문까지 준 기사의 본문
export const feedBodies = new Map();
