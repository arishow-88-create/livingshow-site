// Public login settings: every value here is visible to visitors. The secret keys never go in this file or in git;
// the owner types them into the member sheet's menu (see 로그인_회원/설정_안내.md).
window.LOGIN = {
  api: '',      // Apps Script web app address, https://script.google.com/macros/s/…/exec
  kakao: '',    // Kakao Developers > 앱 > 플랫폼 키 > REST API 키
  naver: '',    // NAVER Developers > 내 애플리케이션 > Client ID
  google: '',   // Google Cloud > Google Auth Platform > 클라이언트 ID
  hold: ['naver']   // not open to everyone yet: the button shows only at /login/?test=naver. Empty this once Naver approves.
};
