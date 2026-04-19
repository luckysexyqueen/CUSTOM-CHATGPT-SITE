
// WebView 메시지 수신 처리
window.addEventListener("message", function(event) {
  const data = event.data;
  try {
    const parsed = typeof data === "string" ? JSON.parse(data) : data;
    if (parsed.type === "FROM_APP") {
      console.log("📩 앱으로부터 수신:", parsed.payload);
      sendMessageToApp("웹뷰가 받았어요!");
    }
  } catch (e) {
    console.warn("메시지 파싱 실패:", e);
  }
});

// 메시지 전송 함수
function sendMessageToApp(payload) {
  const message = JSON.stringify({ type: "FROM_WEBVIEW", payload });

  if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
    window.ReactNativeWebView.postMessage(message);
    console.log("📤 ReactNative에 전송:", message);
  } else if (window.postMessage) {
    window.postMessage(message);
    console.log("📤 Android WebView에 전송:", message);
  } else {
    console.warn("❌ WebView 메시지 전송 API 없음!");
  }
}

// 버튼 생성
document.addEventListener("DOMContentLoaded", () => {
  const btn = document.createElement("button");
  btn.innerText = "📤 앱에 메시지 보내기";
  btn.style = "position: fixed; bottom: 10px; right: 10px; z-index: 99999;";
  btn.onclick = () => sendMessageToApp("버튼 클릭 메시지");
  document.body.appendChild(btn);
});
