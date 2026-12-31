// 파일 위치. 프로젝트 폴더를 기준으로 적습니다.
const ROOT = new URL('../../', import.meta.url);

// 화면 파일(index.html, css, js, 지도 자료)이 있는 폴더
export const PUBLIC_FOLDER = new URL('public/', ROOT);

// 내 기록(공부방, 번역, 보고서 등)을 저장하는 폴더. 인터넷과 GitHub에는 올라가지 않습니다.
export const DATA_FOLDER = new URL('data/', ROOT);

// 인터넷 서버의 주소와 접속 암호가 든 파일
export const PHONE_LINK_FILE = new URL('휴대폰 연결.html', ROOT);
