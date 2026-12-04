const COUNTDOWN = 3; // 카운트다운 시간 설정
const MAX_ROW = 3; // 최대 li 개수 설정
const HEARTBEAT_INTERVAL = 30000; // 30초마다 heartbeat 체크
const PING_TIMEOUT = 5000; // 5초 동안 응답이 없으면 연결 끊김으로 간주

let socket;
let heartbeatInterval;

function getCookie(name) {
    const value = `; ${document.cookie}`;
    const parts = value.split(`; ${name}=`);
    if (parts.length === 2) return parts.pop().split(';').shift();
}

function connectSocket() {
    const user_id = getCookie('user_id');
    socket = new WebSocket(WS_SERVER + '?user_id='+user_id);

    socket.onopen = function() {
        sendMessage();
        startHeartbeat();
    };

    socket.onmessage = function(event) {
        handleIncomingMessage(event);
    };

    socket.onerror = function(error) {
        console.error("WebSocket 오류:", error);
        clearInterval(heartbeatInterval);
        // 여기서 버튼을 끄면 켜주는 곳이 없어 영구 회색이 됨 → onclose 재연결에 맡김
    };

    socket.onclose = function() {
        console.warn("WebSocket 연결 종료");
        reconnectSocket();
    };
}

function reconnectSocket() {
    console.warn("WebSocket 재연결 시도...");
    let delay = 1000
    const attemptReconnect = setInterval(() => {
        if (socket.readyState === WebSocket.CLOSED) {
            connectSocket();
            delay *= 2; // 지연 시간 두 배 증가
        } else {
            clearInterval(attemptReconnect); // 성공적으로 연결되면 인터벌 정지
        }
    }, delay);
}

function handleIncomingMessage(event) {
    const data = JSON.parse(event.data);
    if (data.type === 'heartbeat') {
        startHeartbeat();
        return;
    }

    // 메시지가 비어있지 않은 경우에만 li 요소 생성
    if (data.msg && data.msg.trim()) {
        const { msg, quote_id, known } = data;
        createMessageElement(msg, quote_id, known);
    }
}

function createMessageElement(message, quoteId, known) {
    const li = document.createElement('li');
    const pastelColor = generatePastelColor();
    li.style.backgroundColor = pastelColor;
    li.style.color = getFontColor(pastelColor);

    const messageContainer = document.createElement('div');
    messageContainer.className = 'message-container';
    messageContainer.innerHTML = `${message.replace(/\n/g, '<br>')}`;
    decorateEnglishLine(messageContainer, known); // 영문 명언 줄 내용어만 클릭 대상으로

    const buttonContainer = document.createElement('div');
    buttonContainer.className = 'button-container';

    // 삭제 버튼
    const deleteButton = createButton('delete-btn', '<i class="fas fa-trash-alt"></i>', () => {
        li.remove();
    });

    // 클립보드 복사 버튼
    const copyButton = createButton('copy-btn', '<i class="fas fa-copy"></i>', () => {
        navigator.clipboard.writeText(message).then(() => {
            alert('복사되었습니다.');
        });
    });

    // 공유 버튼
    const shareUrl = 'https://a1.mkeasy.kro.kr?r=/chat&n=' + quoteId;
    const shareButton = createButton('share-btn', '<i class="fas fa-share-square"></i>', () => {
        if (navigator.share) {
            navigator.share({
                title: '명언 카드',
                text: message,
                url: shareUrl
            }).then(() => {
                // alert('명언이 공유되었습니다.');
            }).catch((error) => {
                console.error('공유 실패:', error);
            });
        } else {
            alert('공유 기능을 지원하지 않는 브라우저입니다.');
        }
    });

    // 좋아요 버튼
    const likeButton = createButton('like-btn', '<i class="fas fa-thumbs-up"></i>', async () => {
        // alert('좋아요! 이 명언을 좋아합니다.');
        // 추가적인 로직을 여기에 구현할 수 있습니다.
        const response = await fetch('/chat/like', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ quote_id: quoteId })
        });

        if (response.ok) {
            const data = await response.json();
            showLikeNotification(`👍 좋아요! 현재 좋아요: ${data.like_count} 개`, likeButton);
        } else {
            const errorData = await response.json();
            console.error(errorData.detail)
        }
    });

    // 좋아요 알림 메시지 표시 함수
    function showLikeNotification(message, buttonElement) {
        // 알림 요소가 이미 존재하는지 확인
        let notification = document.getElementById('like-notification');
        if (!notification) {
            notification = document.createElement('div');
            notification.id = 'like-notification';
            document.body.appendChild(notification);
        }

        // 메시지 설정
        notification.innerText = message;
        notification.style.display = 'block';  // 표시
        notification.style.opacity = '1';  // 완전 불투명

        // 버튼의 위치 계산
        const rect = buttonElement.getBoundingClientRect();
        notification.style.position = 'fixed';
        notification.style.top = `${rect.top - 40}px`; // 버튼의 위쪽에서 40px 위에 위치
        notification.style.right = `${window.innerWidth - rect.right + 10}px`; // 버튼의 오른쪽에서 10px 떨어진 위치

        // 3초 후에 사라지도록 설정
        setTimeout(() => {
            notification.style.opacity = '0';  // 점점 투명해짐
            setTimeout(() => {
                notification.style.display = 'none';  // 숨김
            }, 500);  // 투명해지는 시간과 동일
        }, 3000);  // 3초 후
    }

    buttonContainer.appendChild(deleteButton);
    buttonContainer.appendChild(copyButton);
    buttonContainer.appendChild(shareButton);
    buttonContainer.appendChild(likeButton);

    li.appendChild(messageContainer);
    li.appendChild(buttonContainer);
    
    const messagesList = document.getElementById('messages');
    messagesList.insertBefore(li, messagesList.firstChild);

    // li 개수 체크 및 초과 시 제거
    if (messagesList.children.length > MAX_ROW) {
        const lastChild = messagesList.lastChild;
        lastChild.classList.add('shatter');
        setTimeout(() => {
            messagesList.removeChild(lastChild);
        }, 500);
    }
}

function createButton(className, innerHTML, onClick) {
    const button = document.createElement('button');
    button.className = className;
    button.innerHTML = innerHTML;
    button.onclick = onClick;
    return button;
}

// heartbeat 시작
function sendPing() {
    if (socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify({ type: 'ping' }));
}

function startHeartbeat() {
    clearInterval(heartbeatInterval);
    heartbeatInterval = setInterval(() => {
        sendPing();
    }, HEARTBEAT_INTERVAL);
}

// sendMessage 함수 정의
const sendMessage = function() {
    const btn = document.getElementById('quoteButton');
    if (btn.disabled) return; // 카운트다운 중복 실행 방지 (키보드·더블클릭 우회 호출 차단)
    if (socket.readyState !== WebSocket.OPEN) {
        reconnectSocket();
        return;
    }

    // WebSocket이 열린 경우에만 메시지를 전송
    const liCount = document.querySelectorAll('#messages li').length;
    const reqMessage = {'MAX_ROW': MAX_ROW, 'liCount' : liCount.toString()}
    socket.send(JSON.stringify(reqMessage)); // liCount를 문자열로 변환하여 전송

    // 카운트다운 설정
    let countdown = COUNTDOWN;
    const button = disableQuoteButton();
    const interval = setInterval(() => {
        button.textContent = `오늘의 띵언 (${countdown}s)`;
        countdown--;

        // 카운트다운이 끝나면 원래 상태로 복원
        if (countdown < 0) {
            clearInterval(interval);
            button.textContent = `오늘의 띵언 (${COUNTDOWN}s)`;
            button.disabled = false;
            button.style.backgroundColor = '#4a90e2'; // 원래 색상으로 변경
        }
    }, 1000);
};

function handleKeyDown(event) {
    if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault(); // 기본 동작 방지
        sendMessage(); // 메시지 전송 함수 호출
    }
}

function handleSelectStart(event) {
    if (event.target.closest && event.target.closest('.message-container, #word-popup')) return; // 명언·팝업 내 선택 허용
    event.preventDefault(); // 텍스트 선택 방지
}

function handleDoubleClick(event) {
    if (event.target.closest && event.target.closest('.message-container, #word-popup')) return; // 명언 영역 더블클릭 새로고침 제외
    event.preventDefault(); // 기본 동작 방지 (텍스트 선택 방지)
    sendMessage(); // 메시지 전송 함수 호출
}

// ---- 단어 사전 팝업 (DB만 조회, miss면 조용히 무시) ----
const WORD_STOP = new Set(("a an the this that these those my your his her its our their mine yours hers " +
"ours theirs myself yourself himself herself itself ourselves yourselves themselves " +
"i you he she it we they me him us them who whom whose which what whatever whoever " +
"is am are was were be been being do does did doing done have has had having will " +
"would shall should can could may might must ought need dare used to of in on at " +
"by for with about into over after before between through during under above below " +
"up down out off again further then once here there when where why how all any " +
"both each few more most other some such no nor not only own same so than too " +
"very and but or nor for yet as if because until while whereas though although " +
"unless since than that whether either neither not no yes on off up down in out").split(" "));
const wordCache = {}; // 조회 결과 메모리 캐시

function decorateEnglishLine(container, known) {
    // 첫 <br> 이전(영문 명언 줄)의 내용어만 span.w로 감싸기. 번역·저자는 제외
    // known(DB에 뜻 있음)에만 has-def로 살짝 굵게 힌트
    const knownSet = known && known.length ? new Set(known.map((w) => String(w).toLowerCase())) : null;
    for (const node of Array.from(container.childNodes)) {
        if (node.nodeName === 'BR') break;
        if (node.nodeType !== 3) continue;
        const frag = document.createDocumentFragment();
        const re = /[A-Za-z]+/g;
        let last = 0, m;
        const prefix = node.textContent.startsWith('명언: ') ? '명언: ' : '';
        const text = node.textContent.slice(prefix.length);
        if (prefix) frag.appendChild(document.createTextNode(prefix));
        while ((m = re.exec(text))) {
            frag.appendChild(document.createTextNode(text.slice(last, m.index)));
            const w = m[0].toLowerCase();
            if (WORD_STOP.has(w)) {
                frag.appendChild(document.createTextNode(m[0]));
            } else {
                const s = document.createElement('span');
                s.className = 'w' + (knownSet && knownSet.has(w) ? ' has-def' : '');
                s.dataset.w = w;
                s.textContent = m[0];
                frag.appendChild(s);
            }
            last = m.index + m[0].length;
        }
        frag.appendChild(document.createTextNode(text.slice(last)));
        container.replaceChild(frag, node);
    }
}

async function showWordPopup(word, anchor) {
    let d = wordCache[word];
    if (!d) {
        const r = await fetch('/chat/word?w=' + encodeURIComponent(word));
        if (!r.ok) return; // miss·제외어는 팝업 없음 (외부 호출 금지)
        d = wordCache[word] = await r.json();
    }
    let p = document.getElementById('word-popup');
    if (!p) {
        p = document.createElement('div');
        p.id = 'word-popup';
        document.body.appendChild(p);
        p.addEventListener('click', (e) => {
            if (e.target.closest('[data-say]')) speakWord(p._word);
            if (e.target.closest('[data-close]')) { clearTimeout(p._t); p.style.display = 'none'; }
        });
    }
    p._word = word;
    p.innerHTML = '<button class="wp-x" data-close="1" aria-label="닫기">✕</button>'
        + '<div class="wp-head"><b class="wp-w"></b><span class="wp-ph"></span>'
        + '<button class="wp-say" data-say="1" aria-label="발음 듣기"><i class="fas fa-volume-up"></i></button></div>'
        + '<div class="wp-ko"></div><div class="wp-en"></div><div class="wp-empty"></div>';
    p.querySelector('.wp-w').textContent = d.word;
    if (d.phonetic) p.querySelector('.wp-ph').textContent = '/' + d.phonetic + '/';
    if (d.meaning_ko) p.querySelector('.wp-ko').textContent = d.meaning_ko;
    if (d.def_en) p.querySelector('.wp-en').textContent = d.def_en;
    if (!d.meaning_ko && !d.def_en) p.querySelector('.wp-empty').textContent = '뜻을 찾지 못했습니다.';
    p.style.display = 'block';
    clearTimeout(p._t);
    p._t = setTimeout(() => { p.style.display = 'none'; }, 30000);
}

function speakWord(word) {
    const d = wordCache[word];
    if (d && d.audio_url) { new Audio(d.audio_url).play(); return; } // 파일 대신 URL만 재생
    speechSynthesis.cancel();
    speechSynthesis.speak(new SpeechSynthesisUtterance(word)); // 폴백: 브라우저 TTS
}

document.addEventListener('click', (e) => {
    const s = e.target.closest && e.target.closest('span.w');
    if (s) showWordPopup(s.dataset.w, s);
});

// UI 관련 설정
function setupUIHandlers() {
    document.removeEventListener('keydown', handleKeyDown);
    document.removeEventListener('selectstart', handleSelectStart);
    document.removeEventListener('dblclick', handleDoubleClick);
     
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('selectstart', handleSelectStart);
    document.addEventListener('dblclick', handleDoubleClick);
    document.getElementById('quoteButton').addEventListener('click', sendMessage); 
}

// 오늘의 명언 버튼 비활성화
function disableQuoteButton() {
    const button = document.getElementById('quoteButton');
    button.disabled = true;
    button.style.backgroundColor = 'gray';
    return button;
}

// 파스텔 색상 목록을 반환하는 함수
function getPastelColors() {
    const colors = [
        [255, 182, 193], [255, 192, 203], [255, 204, 229], [255, 218, 185],
        [255, 240, 245], [255, 228, 225], [255, 228, 196], [255, 218, 185],
        [255, 239, 170], [255, 228, 181], [255, 228, 225], [255, 248, 220],
        [255, 218, 185], [255, 228, 196], [255, 228, 204], [240, 230, 140],
        [255, 239, 172], [250, 240, 190], [245, 222, 179], [255, 239, 204],
        [255, 224, 196], [255, 240, 245], [255, 218, 185], [255, 193, 203],
        [255, 228, 196], [255, 240, 245], [224, 255, 255], [200, 224, 255],
        [204, 204, 255], [224, 224, 255], [240, 240, 255], [230, 230, 250],
        [255, 179, 186], [255, 204, 204], [255, 204, 255], [204, 255, 204],
        [255, 204, 255], [255, 240, 245], [255, 204, 229], [224, 255, 255],
        [240, 230, 140], [255, 250, 205], [255, 228, 181], [255, 218, 185],
        [255, 239, 204], [255, 204, 204], [255, 240, 245], [255, 192, 203],
        [255, 224, 196], [255, 218, 185], [255, 240, 245], [255, 224, 204],
        [255, 240, 245], [255, 228, 205], [255, 240, 245], [255, 218, 203],
        [255, 218, 185], [255, 240, 245], [255, 204, 204], [255, 204, 229],
        [255, 224, 196], [255, 239, 204], [255, 240, 245], [255, 240, 240],
        [200, 224, 255], [204, 204, 255], [224, 224, 255], [240, 240, 255],
        [230, 230, 250], [255, 179, 186], [255, 204, 204], [255, 204, 255],
        [204, 255, 204], [255, 204, 255], [255, 240, 245], [255, 204, 229],
        [224, 255, 255], [240, 230, 140], [255, 250, 205], [255, 228, 181],
        [255, 218, 185], [255, 239, 204], [255, 204, 204], [255, 240, 245],
        [255, 192, 203], [255, 224, 196], [255, 218, 185], [255, 240, 245],
        [255, 224, 204], [255, 240, 245], [255, 228, 205], [255, 240, 245],
        [255, 218, 203], [255, 218, 185], [255, 240, 245], [255, 204, 204],
        [255, 204, 229], [255, 224, 196], [255, 239, 204], [255, 240, 245],
        [255, 240, 240], [200, 224, 255], [204, 204, 255], [224, 224, 255],
        [240, 240, 255], [230, 230, 250], [255, 179, 186], [255, 204, 204],
        [255, 204, 255], [204, 255, 204], [255, 204, 255], [255, 240, 245],
        [255, 204, 229], [224, 255, 255], [240, 230, 140], [255, 250, 205],
        [255, 228, 181], [255, 218, 185], [255, 239, 204], [255, 204, 204],
        [255, 240, 245], [255, 192, 203], [255, 224, 196], [255, 218, 185],
        [255, 240, 245], [255, 224, 204], [255, 240, 245], [255, 228, 205],
        [255, 240, 245], [255, 218, 203], [255, 218, 185], [255, 240, 245],
        [255, 204, 204], [255, 204, 229], [255, 224, 196], [255, 239, 204],
        [255, 240, 245], [255, 240, 240]
    ];
    return colors;    
}

// 파스텔 색상 생성 함수
// function generatePastelColor() {
//     const r = Math.floor(Math.random() * 256);
//     const g = Math.floor(Math.random() * 256);
//     const b = Math.floor(Math.random() * 256);
//     return `rgba(${r}, ${g}, ${b}, 0.6)`; // 투명도 0.6
// }

// 파스텔 색상 생성 함수
function generatePastelColor() {
    const colors = getPastelColors();
    const randomIndex = Math.floor(Math.random() * colors.length);
    const [r, g, b] = colors[randomIndex];
    return `rgba(${r}, ${g}, ${b}, 0.6)`; // 투명도 0.6
}

// 폰트 색상 결정 함수
function getFontColor(backgroundColor) {
    const rgb = backgroundColor.match(/\d+/g);
    const brightness = (parseInt(rgb[0]) * 0.299 + parseInt(rgb[1]) * 0.587 + parseInt(rgb[2]) * 0.114);
    return brightness > 120 ? 'black' : 'white'; // 밝기 기준 조정
}

// 초기화
setupUIHandlers();
connectSocket();