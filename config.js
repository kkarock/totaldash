// 대시보드 설정 — 학생 정보가 아니므로 GitHub에 올려도 안전한 값만 넣는다.
// 세 값이 비어 있으면 '데모 모드'(가짜 데이터)로 동작한다.
window.APP_CONFIG = {
  // Google Cloud 콘솔 > API 및 서비스 > 사용자 인증 정보 > OAuth 2.0 클라이언트 ID
  CLIENT_ID: '965035020179-6u9pcgv6g75vrolbnr4psga9cv1fth4k.apps.googleusercontent.com',
  // 구글 드라이브 전용 데이터 폴더의 ID (폴더 주소 https://drive.google.com/drive/folders/<여기>)
  DATA_FOLDER_ID: '1i2IaxlciQ4V-WAMSc0SEDoP0qYYjrtYp',
  // 메모·관심학과 구글 시트의 ID (시트 주소 https://docs.google.com/spreadsheets/d/<여기>/edit)
  MEMO_SHEET_ID: '1xXFdfmdq8L40FnOKn06d1FXMjiKqpisnyRpfPN-TadQ',
  // 학교 구글 워크스페이스 도메인 (로그인 화면에서 학교 계정을 우선 제안)
  SCHOOL_DOMAIN: 'honam.hs.kr',
  // 학생 계정 형식: 이 형식의 계정으로 로그인하면 '학생 화면'(자기 정보만)으로 열린다. 괄호 안이 학번.
  // 실제로 볼 수 있는 범위는 드라이브 공유가 정한다(학생 폴더는 그 학생 계정에만 공유).
  STUDENT_EMAIL: '^26hn(\\d{4})@honam\\.hs\\.kr$',
};
