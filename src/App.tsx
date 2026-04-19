
import { useEffect } from 'react';
import './App.css';

function App() {
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      try {
        const data = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
        if (data.type === "FROM_APP") {
          console.log("📩 앱에서 받은 메시지:", data.payload);
          sendMessageToApp("웹뷰가 받았어요!");
        }
      } catch (e) {
        console.warn("메시지 파싱 실패:", e);
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  const sendMessageToApp = (payload: string) => {
    const message = JSON.stringify({ type: "FROM_WEBVIEW", payload });
    if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
      window.ReactNativeWebView.postMessage(message);
      console.log("📤 ReactNative에 전송:", message);
    } else if (window.postMessage) {
      window.postMessage(message);
      console.log("📤 일반 WebView에 전송:", message);
    } else {
      console.warn("❌ WebView 메시지 전송 API 없음!");
    }
  };

  return (
    <div className="App">
      <h1>WebView 테스트 페이지</h1>
      <button
        onClick={() => sendMessageToApp("버튼 클릭 메시지")}
        style={{ padding: "10px", marginTop: "20px", fontSize: "16px" }}
      >
        📤 앱에 메시지 보내기
      </button>
    </div>
  );
}

export default App;
