/* en-ko-sw.js — 영어↔한글 발음기 오프라인 캐시 (PWA 서비스워커)
 *
 * 캐시에 넣는 것 (5개): en-ko.html · en-ko-manifest.json · 아이콘 3개
 * 전략: 이 파일들에 대해서만 '네트워크 우선 → 실패하면 캐시'.
 *   - 온라인이면 항상 새 파일을 받아 캐시를 바꿔치기한다 → 배포 즉시 최신 내용, 업데이트가 꼬이지 않음
 *   - 오프라인이면 마지막으로 받아 둔 캐시로 화면을 연다
 *   - 다른 계산기 페이지·외부 요청(글꼴·통계)은 가로채지 않는다
 * 수정한 뒤에는 아래 VERSION 을 올린다(예: en-ko-v5). 예전 캐시는 activate 에서 지워진다.
 *
 * 2026-12-30 문장 번역 추가: api.mymemory.translated.net 요청은 캐시하지 않고 네트워크로 그대로 보낸다(fetch 이벤트에서 손대지 않음).
 * 오프라인일 때도 그 요청은 브라우저가 실패 처리하고, 페이지 쪽에서 안내 문구로 던져 준다.
 * 2026-12-30(2) 상단 여백 축소·답 먼저 보이기 개편: 결과 카드를 입력창 바로 아래로, 예시·도움말은 아래로 → 캐시 en-ko-v4.
 * 2027-01-01 v5 데이터 강화: 약어·브랜드·IT·일상 표현 보강 + 모르는 단어 추정 발음·온라인 뜻 찾기 → 캐시 en-ko-v5.
 * 2027-01-01 v5.1 오타 수정: LED 발음 엘이다 → 엘이디 → 캐시 en-ko-v5.1.
 * 2027-01-01 v5.2: 한글→영어 탭 발음 역인덱스(셀렉트·다운로드 등 외래어 역검색) + 온라인 번역 성공 시 큰 못 찾음 상자 정리 → 캐시 en-ko-v5.2.
 */
var VERSION = 'en-ko-v5.2';
var TRANSLATE_HOST = 'api.mymemory.translated.net';   // 무료 번역 API — 캐시 금지 · 네트워크 패스스루
var PRECACHE = [
  './en-ko.html',
  './en-ko-manifest.json',
  './en-ko-icon-192.png',
  './en-ko-icon-512.png',
  './en-ko-icon-maskable-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(VERSION).then(function (cache) {
      // HTTP 캐시를 건너뛰고 새로 받아 둔다
      return cache.addAll(PRECACHE.map(function (u) {
        return new Request(u, { cache: 'reload' });
      }));
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) {
        return k.indexOf('en-ko-') === 0 && k !== VERSION;
      }).map(function (k) {
        return caches.delete(k);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

// 이 사이트의 en-ko 파일이면 캐시 키로 쓸 경로를, 아니면 null 을 돌려준다
function cacheKeyOf(url) {
  if (url.origin !== self.location.origin) return null;
  var scope = new URL(self.registration.scope).pathname;   // 예: /smart-biz-calc/
  var p = url.pathname;
  if (p === scope + 'en-ko.html' ||
      p === scope + 'en-ko-manifest.json' ||
      p === scope + 'en-ko-icon-192.png' ||
      p === scope + 'en-ko-icon-512.png' ||
      p === scope + 'en-ko-icon-maskable-512.png') {
    return p;
  }
  return null;
}

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  // 외부 무료 번역 API 는 캐시에 넣지 않고 브라우저가 네트워크로 바로 보내게 둔다(respondWith 안 함)
  if (url.hostname === TRANSLATE_HOST) return;
  var key = cacheKeyOf(url);
  if (!key) return;   // en-ko 밖의 요청은 브라우저가 그대로 처리

  event.respondWith(
    caches.open(VERSION).then(function (cache) {
      return fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(function (res) {
        if (res && res.ok) cache.put(key, res.clone());
        return res;
      }).catch(function () {
        return cache.match(key).then(function (hit) {
          if (hit) return hit;
          if (req.mode === 'navigate') {
            return cache.match(new URL('./en-ko.html', self.registration.scope).pathname);
          }
          return new Response('', { status: 504, statusText: 'offline' });
        });
      });
    })
  );
});
