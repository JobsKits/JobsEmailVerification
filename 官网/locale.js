(() => {
  'use strict';

  const names = {
    'zh-Hans': '🇨🇳 简体中文', 'zh-Hant': '🇨🇳 繁體中文', bo: '🇨🇳 བོད་ཡིག',
    en: '🇬🇧 English', ja: '🇯🇵 日本語', fr: '🇫🇷 Français', es: '🇪🇸 Español',
    de: '🇩🇪 Deutsch', ru: '🇷🇺 Русский', ko: '🇰🇷 한국어'
  };
  const locales = Object.keys(names);
  // Columns follow the language menu, including the two Chinese scripts and Tibetan.
  const strings = {
    gesture: '拖动旋转 · 点击开合|拖曳旋轉 · 點按開合|འདྲུད་ནས་བསྐོར། མནན་ནས་ཁ་ཕྱེ་བརྒྱབ།|Drag to rotate · Tap to open or close|ドラッグで回転 · タップで開閉|Glisser pour tourner · Toucher pour ouvrir ou fermer|Arrastra para girar · Toca para abrir o cerrar|Ziehen zum Drehen · Tippen zum Öffnen oder Schließen|Вращайте перетаскиванием · Нажмите, чтобы открыть или закрыть|드래그하여 회전 · 눌러서 열고 닫기',
    closeEnvelope: '收起验证信封|收起驗證信封|ཡིག་ཤུབས་ཁ་རྒྱག|Close verification envelope|認証用の封筒を閉じる|Fermer l’enveloppe|Cerrar el sobre|Umschlag schließen|Закрыть конверт|인증 봉투 닫기',
    openEnvelope: '打开验证信封|打開驗證信封|ཡིག་ཤུབས་ཁ་ཕྱེ།|Open verification envelope|認証用の封筒を開く|Ouvrir l’enveloppe|Abrir el sobre|Umschlag öffnen|Открыть конверт|인증 봉투 열기',
    platform: '选择平台与语言|選擇平台與語言|ལས་སྟེགས་དང་སྐད་ཡིག་འདེམས།|Platform and language|プラットフォームと言語|Plateforme et langage|Plataforma y lenguaje|Plattform und Sprache|Платформа и язык|플랫폼 및 언어',
    backend: '服务端|伺服器端|ཞབས་ཞུ་ཆས།|Server|サーバー|Serveur|Servidor|Server|Сервер|서버',
    native: '原生应用|原生應用|གདོད་མའི་ཉེར་སྤྱོད།|Native apps|ネイティブアプリ|Applications natives|Aplicaciones nativas|Native Apps|Нативные приложения|네이티브 앱',
    hybrid: '跨平台与小程序|跨平台與小程式|ལས་སྟེགས་སྣ་མང་།|Cross-platform & mini apps|クロスプラットフォームとミニアプリ|Multiplateforme et mini-apps|Multiplataforma y miniapps|Cross-Plattform und Mini-Apps|Кроссплатформенные и мини-приложения|크로스 플랫폼 및 미니 앱',
    web: '网页端|網頁端|དྲ་ངོས།|Web|ウェブ|Web|Web|Web|Веб|웹',
    gateway: '将 api.example.com 换成自己的业务后端。客户端只传会话凭据，由后端校验请求并添加业务密钥。|將 api.example.com 換成自己的業務後端。用戶端只傳工作階段憑證，由後端驗證請求並加入業務金鑰。|api.example.com རང་གི་ཞབས་ཞུ་ཆས་སུ་བརྗེ། སྤྱོད་མཁན་ཕྱོགས་ནས་གླེང་མོལ་གྱི་དཔང་རྟགས་ཁོ་ན་སྤྲོད། གསང་ལྡེ་ཞབས་ཞུ་ཆས་སུ་ཉར།|Replace api.example.com with your backend. Send only a session token. Your server validates the request and adds the API key.|api.example.com を自社のサーバーに置き換えます。アプリはセッショントークンだけを渡し、サーバーが検証後に API キーを追加します。|Remplacez api.example.com par votre serveur. Le client envoie son jeton de session. Le serveur vérifie la requête et ajoute la clé API.|Sustituye api.example.com por tu servidor. Envía solo el token de sesión. El servidor valida la solicitud y añade la clave de API.|Ersetze api.example.com durch dein Backend. Die App sendet nur das Sitzungstoken. Der Server prüft die Anfrage und ergänzt den API-Schlüssel.|Замените api.example.com адресом своего сервера. Клиент передаёт токен сессии. Сервер проверяет запрос и добавляет ключ API.|api.example.com을 자체 서버 주소로 바꾸세요. 앱은 세션 토큰만 보내고 서버에서 요청을 검증한 뒤 API 키를 추가합니다.',
    theme: '主题|主題|བཟོ་ལྟ།|Theme|テーマ|Thème|Tema|Design|Тема|테마',
    language: '语言|語言|སྐད་ཡིག|Language|言語|Langue|Idioma|Sprache|Язык|언어',
    light: '白天|白天|འོད་གསལ།|Light|ライト|Clair|Claro|Hell|Светлая|라이트',
    dark: '黑夜|黑夜|མུན་ནག|Dark|ダーク|Sombre|Oscuro|Dunkel|Тёмная|다크',
    system: '跟随系统|跟隨系統|མ་ལག་ལྟར།|System|システムに従う|Système|Sistema|System|Системная|시스템 설정',
    skip: '跳到正文|跳到正文|ནང་དོན་ལ་མཆོང་།|Skip to content|本文に移動|Aller au contenu|Ir al contenido|Zum Inhalt|К содержанию|본문으로 이동',
    deploy: "部署状态|部署狀態|འགྲེམ་སྤེལ།|Deployments|デプロイ状況|Déploiements|Despliegues|Bereitstellung|Развёртывание|배포 현황",
    api: "API 参考|API 參考|API ལམ་སྟོན།|API reference|API リファレンス|Référence API|Referencia API|API-Referenz|Справка API|API 참조",
    docs: "部署指南|部署指南|ལམ་སྟོན།|Deploy guide|導入ガイド|Guide|Guía|Anleitung|Руководство|배포 가이드",
    hero: "邮箱验证，|信箱驗證，|གློག་འཕྲིན་ར་སྤྲོད།|Verify email|メール認証を|Vérifiez les e-mails|Verifica correos|E-Mail-Prüfung|Проверка почты|이메일 인증,",
    hook: "一套 API 搞定。|一套 API 搞定。|API གཅིག་གིས་ཆོག|with one API.|1 つの API で。|avec une seule API.|con una API.|mit einer API.|через один API.|하나의 API로.",
    intro: "用六位验证码或邮件链接确认邮箱。多个业务共享验证服务，各自管理用户账户。|用六位驗證碼或郵件連結確認信箱。多個服務共用驗證功能，各自管理使用者帳戶。|ཨང་གྲངས་དྲུག་གམ་གློག་འཕྲིན་སྦྲེལ་ཐག་གིས་ར་སྤྲོད་བྱེད། ཞབས་ཞུ་རེས་རང་གི་ཐོ་ཁྲ་དོ་དམ་བྱེད།|Send a six-digit code or a confirmation link. Share verification across apps while each app keeps its own user accounts.|6 桁のコードかメールのリンクで確認。認証を共有しながら、各アプリでユーザーを管理できます。|Envoyez un code à six chiffres ou un lien de confirmation. Chaque application garde ses propres comptes.|Envía un código de seis dígitos o un enlace. Cada aplicación conserva sus propias cuentas de usuario.|Mit sechsstelligen Codes oder Links bestätigen. Jede App verwaltet ihre Benutzerkonten selbst.|Отправьте шестизначный код или ссылку. У каждого приложения своя база пользователей.|6자리 코드 또는 링크로 이메일을 확인하세요. 여러 서비스가 인증을 공유하고 사용자 계정은 각자 관리합니다.",
    start: "接入 API|串接 API|API སྦྲེལ།|Use the API|API を使う|Intégrer l’API|Usar la API|API einbinden|Подключить API|API 연동",
    download: "下载源码|下載原始碼|ཁུངས་ཨང་ཕབ་ལེན།|Download source|ソースを取得|Code source|Código fuente|Quellcode|Скачать код|소스 다운로드",
    check: "实时检测|即時檢測|ད་ལྟ་ཞིབ་བཤེར།|Check now|今すぐ確認|Vérifier|Comprobar|Jetzt prüfen|Проверить|지금 확인",
    checking: "检测中…|檢測中…|ཞིབ་བཤེར་བཞིན་པ།|Checking…|確認中…|Vérification…|Verificando…|Wird geprüft…|Проверка…|확인 중…",
    build: "官网构建|官網建置|དྲ་ཚིགས་བཟོས་པ།|Site built|サイトビルド|Site généré|Sitio generado|Website erstellt|Сборка сайта|사이트 빌드",
    retry: "重新加载|重新載入|སླར་འཇུག|Reload|再読み込み|Recharger|Recargar|Neu laden|Обновить|다시 로드",
    sandbox: "联调沙箱|測試沙箱|ཚོད་ལྟ།|Sandbox|サンドボックス|Bac à sable|Pruebas|Sandbox|Песочница|샌드박스",
    production: "生产环境|正式環境|དངོས་སྤྱོད།|Production|本番環境|Production|Producción|Produktion|Продакшен|프로덕션",
    demo: "模拟投递|模擬投遞|ཚོད་ལྟའི་བསྐུར་བ།|Simulated delivery|送信シミュレーション|Envoi simulé|Envío simulado|Simulierter Versand|Имитация отправки|모의 발송",
    formal: "正式服务|正式服務|ཞབས་ཞུ་དངོས།|Live service|本番サービス|Service réel|Servicio real|Live-Dienst|Рабочая служба|실서비스",
    noAddress: "尚未发布服务地址|尚未發布服務位址|ཞབས་ཞུའི་ཤག་གནས་མེད།|No service URL published|URL 未公開|URL non publiée|URL sin publicar|Keine URL veröffentlicht|Адрес не опубликован|공개된 주소 없음",
    atBuild: "部署时|部署時|འགྲེམ་སྐབས།|At deploy|公開時|Au déploiement|Al desplegar|Beim Deploy|При запуске|배포 시",
    live: "实时|即時|ད་ལྟ།|Live|現在|En direct|Ahora|Aktuell|Сейчас|실시간",
    unknown: "未知|未知|མི་ཤེས།|Unknown|不明|Inconnu|Sin datos|Unbekannt|Неизвестно|알 수 없음",
    good: "正常|正常|རྒྱུན་ལྡན།|Healthy|正常|Disponible|Disponible|Verfügbar|В норме|정상",
    bad: "异常|異常|རྒྱུན་མིན།|Issue|異常|Incident|Error|Fehler|Ошибка|오류",
    unreachable: "无法确认|無法確認|གཏན་མ་ཁེལ།|Unconfirmed|確認不可|Non confirmé|Sin confirmar|Unbestätigt|Нет ответа|확인 불가",
    unchecked: "未检测|未檢測|བརྟག་མེད།|Not checked|未確認|Non vérifié|Sin verificar|Ungeprüft|Нет проверки|미확인",
    caution: "沙箱仅接受 @example.com，不发送真实邮件。健康检查不验证收件。|沙箱僅接受 @example.com，不會寄出郵件。健康檢查不驗證收件。|ཚོད་ལྟར་ @example.com ཁོ་ན་སྤྱོད། གློག་འཕྲིན་དངོས་མི་བསྐུར། བརྟག་དཔྱད་ཀྱིས་འབྱོར་མིན་མི་ཤེས།|The sandbox accepts only @example.com and sends no email. Health checks do not test delivery.|テストは @example.com のみ対応。実際の送信や受信確認は行いません。|Le bac à sable accepte uniquement @example.com sans envoyer d’e-mail. Le contrôle ne teste pas la réception.|Las pruebas solo admiten @example.com y no envían correos. El control no comprueba la entrega.|Die Sandbox erlaubt nur @example.com und sendet keine E-Mails. Der Status prüft keine Zustellung.|В песочнице только адреса @example.com, без отправки писем. Проверка не подтверждает доставку.|샌드박스는 @example.com 주소만 받으며 메일을 보내지 않습니다. 상태 확인은 수신 여부를 검사하지 않습니다.",
    server: "在业务服务端设置环境变量。请勿把密钥放在浏览器或 App 里。|在後端設定環境變數。請勿將密鑰放入瀏覽器或 App。|ཞབས་ཞུ་ཆས་སུ་ཁོར་ཡུག་འགྱུར་ཚད་སྒྲིགས། གསང་ལྡེ་སྤྱོད་མཁན་ཕྱོགས་སུ་མ་འཇོག|Set environment variables on your server. Keep keys out of browsers and apps.|環境変数はサーバー側で設定してください。ブラウザやアプリに秘密鍵を置かないでください。|Définissez les variables côté serveur. Gardez vos clés hors du navigateur et des applications.|Define las variables en el servidor. No incluyas claves en el navegador ni en las apps.|Umgebungsvariablen nur auf dem Server setzen. Keine Schlüssel im Browser oder in Apps speichern.|Задайте переменные на сервере. Не храните ключи в браузере или приложениях.|환경 변수는 서버에서 설정하세요. 브라우저나 앱에 키를 저장하지 마세요.",
    guide: "接入文档|串接文件|སྦྲེལ་མཐུད་ཡིག་ཆ།|Integration guide|連携ガイド|Guide API|Guía de integración|Integrationshilfe|Интеграция|연동 문서",
    copy: "复制|複製|འདྲ་བཤུས།|Copy|コピー|Copier|Copiar|Kopieren|Копировать|복사",
    copied: "已复制|已複製|བཤུས་ཟིན།|Copied|コピーしました|Copié|Copiado|Kopiert|Скопировано|복사됨",
    selected: "请复制已选内容|請複製所選內容|བདམས་པ་བཤུས།|Copy the selection|選択範囲をコピーしてください|Copiez la sélection|Copia la selección|Auswahl kopieren|Скопируйте выделение|선택한 내용을 복사하세요",
    send: "申请验证|申請驗證|ར་སྤྲོད་ཞུ་བ།|Request verification|認証を申請|Demander un code|Solicitar verificación|Anfordern|Начать проверку|인증 요청",
    verify: "校验数字码|核對數字碼|ཨང་རྟགས་ཞིབ་བཤེར།|Verify code|コード確認|Vérifier le code|Verificar código|Code prüfen|Проверить код|코드 검증",
    status: "查询状态|查詢狀態|གནས་སྟངས་འཚོལ།|Get status|状態の取得|Consulter l’état|Consultar estado|Status abrufen|Получить статус|상태 조회",
    consume: "领取结果|取得結果|འབྲས་བུ་ལེན།|Claim result|結果の取得|Utiliser le résultat|Canjear resultado|Ergebnis einlösen|Получить результат|결과 사용",
    confirm: "确认链接|確認連結|སྦྲེལ་ཐག་གཏན་འཁེལ།|Confirm link|リンク認証|Confirmer le lien|Confirmar enlace|Link bestätigen|Подтвердить ссылку|링크 확인",
    sendHint: "新请求用独立 UUID 作幂等键，重试沿用原键。收到 202 后保存 requestId。|新請求以獨立 UUID 作冪等鍵，重試時沿用。收到 202 後儲存 requestId。|ཞུ་བ་རེར་ UUID གསར་པ་སྤྱོད། བསྐྱར་དུ་ལྡེ་མིག་སྔ་མ་སྤྱོད། 202 རྗེས་ requestId ཉར།|Use a new UUID per request and reuse it for retries. Save requestId on 202.|申請ごとに UUID を生成し、再試行時は同じ値を使用。202 で requestId を保存。|Un UUID par demande, à réutiliser pour les nouvelles tentatives. Conservez requestId après 202.|Usa un UUID por solicitud y repítelo al reintentar. Guarda requestId tras el 202.|Pro Anfrage eine UUID, bei Wiederholungen dieselbe. Bei 202 requestId speichern.|Каждому запросу свой UUID, при повторах тот же. После 202 сохраните requestId.|요청별로 새 UUID를 만들고 재시도 시 재사용하세요. 202 응답의 requestId를 보관하세요.",
    verifyHint: "六位数字用字符串传递，保留开头的零。验证有效期为 5 分钟。|六位數字以字串傳遞，保留開頭的零。效期 5 分鐘。|ཨང་གྲངས་དྲུག་ཡིག་ཕྲེང་དུ་སྤྲོད། ཐོག་མའི་ཀླད་ཀོར་ཉར། སྐར་མ་ 5 ནང་ཚུན།|Pass six digits as a string to preserve leading zeros. Valid for five minutes.|6 桁を先頭の 0 を含む文字列で送信。有効期限は 5 分です。|Envoyez six chiffres comme texte en conservant les zéros initiaux. Validité de cinq minutes.|Envía seis dígitos como texto con los ceros iniciales. Validez de cinco minutos.|Sechs Ziffern als Text mit führenden Nullen senden. Fünf Minuten gültig.|Передайте шесть цифр строкой с начальными нулями. Срок действия — пять минут.|앞자리 0이 유지되도록 6자리 문자열을 사용하세요. 유효 시간은 5분입니다.",
    statusHint: "验证通过后再领取结果。到期后停止查询。|通過後再取得結果。到期後停止查詢。|ར་སྤྲོད་རྗེས་འབྲས་བུ་ལེན། དུས་ཡོལ་ན་འཚོལ་མཚམས་འཇོག|Claim after verification. Stop polling at expiry.|確認後に結果を取得し、期限後は照会を終了します。|Utilisez le résultat après vérification. Arrêtez à expiration.|Canjea tras verificar. Deja de consultar al caducar.|Nach der Bestätigung einlösen. Nach Ablauf nicht weiter abfragen.|Получите результат после проверки. По истечении срока прекратите опрос.|인증 후 결과를 사용하고 만료 시 조회를 중단하세요.",
    consumeHint: "使用原请求的邮箱和用途。仅可领取一次，重复领取返回 409。|使用原始信箱與用途，僅可取得一次。重複請求回傳 409。|གློག་འཕྲིན་དང་དགོས་དོན་སྔ་མ་སྤྱོད། ཐེངས་གཅིག་ཁོ་ན། བསྐྱར་ན་ 409།|Use the original address and purpose. A second claim returns 409.|元のアドレスと用途で一度だけ取得。再取得は 409 です。|Réutilisez l’adresse et le motif initiaux. Une deuxième tentative renvoie 409.|Usa la dirección y el propósito originales. Repetir devuelve 409.|Ursprüngliche Adresse und Zweck verwenden. Erneuter Abruf ergibt 409.|Передайте исходный адрес и цель. Повторный запрос вернёт 409.|기존 주소와 용도를 사용하세요. 재사용 시 409가 반환됩니다.",
    confirmHint: "确认页在用户主动点击后提交令牌。业务端通常无需调用。|使用者按下確認後提交權杖。一般後端不需呼叫。|མནན་རྗེས་ངོས་འཛིན་རྟགས་སྐྱེལ། ཞབས་ཞུ་ཆས་ལ་འདི་མི་དགོས།|The confirmation page submits the token on click. Apps normally skip this call.|確認ページがクリック後にトークンを送信。通常アプリから呼び出す必要はありません。|La page de confirmation envoie le jeton au clic. Les applications n’ont pas à le faire.|La página envía el token al confirmar. Las apps suelen omitir esta llamada.|Die Bestätigungsseite sendet das Token nach dem Klick. Apps müssen das nicht tun.|Страница отправляет токен после клика. Приложение обычно не вызывает этот метод.|확인 페이지가 클릭 시 토큰을 전송합니다. 보통 앱에서 호출할 필요가 없습니다.",
    startPage: "回到顶部|回到頂端|རྩེར་ལོག|Back to top|先頭へ|Haut de page|Ir arriba|Nach oben|Наверх|맨 위로",
    endPage: "到底部|到頁尾|མཇུག་ལ་འགྲོ|Go to bottom|末尾へ|Bas de page|Ir abajo|Nach unten|Вниз|맨 아래로"
  };

  const root = document.documentElement;
  const options = { theme: ['light', 'dark', 'system'], language: ['system', ...locales] };
  const preferences = { theme: 'system', language: 'system' };

  function resolveLanguage() {
    if (preferences.language !== 'system') return preferences.language;
    for (const tag of navigator.languages || [navigator.language]) {
      const code = tag.toLowerCase().split('-')[0];
      if (code === 'zh') return /-(?:hant|tw|hk|mo)\b/i.test(tag) ? 'zh-Hant' : 'zh-Hans';
      if (locales.includes(code)) return code;
    }
    return 'zh-Hans';
  }

  function t(key) {
    if (!Object.hasOwn(strings, key)) return key;
    return strings[key].split('|')[locales.indexOf(root.lang)];
  }

  const dark = matchMedia('(prefers-color-scheme: dark)');
  function setTheme() {
    root.dataset.theme = preferences.theme;
    root.dataset.scheme = preferences.theme === 'system'
      ? (dark.matches ? 'dark' : 'light') : preferences.theme;
  }
  dark.addEventListener('change', setTheme);

  function apply() {
    setTheme();
    root.lang = resolveLanguage();
    document.querySelectorAll('[data-text]').forEach(node => {
      node.textContent = t(node.dataset.text);
    });
    for (const key of Object.keys(options)) {
      const button = document.getElementById(key);
      if (button) button.setAttribute('aria-label', t(key) + ' · ' + (names[preferences[key]] || t(preferences[key])));
    }
    window.dispatchEvent(new Event('jobs-language'));
  }

  function read() {
    for (const key of Object.keys(options)) {
      try {
        const value = localStorage.getItem('jev.' + key);
        preferences[key] = options[key].includes(value) ? value : 'system';
      } catch { /* Private browsing still supports changes for the current tab. */ }
    }
    apply();
  }

  function setupMenus() {
    const picker = document.getElementById('picker');
    if (!picker) return;
    let current;

    function close(restore = false) {
      if (!current) return;
      current.setAttribute('aria-expanded', 'false');
      if (restore) current.focus();
      current = null;
      picker.inert = true;
    }

    function position() {
      if (!current) return;
      const anchor = current.getBoundingClientRect();
      picker.style.top = anchor.bottom + 'px';
      picker.style.maxHeight = Math.max(0, window.innerHeight - anchor.bottom - 8) + 'px';
      picker.style.left = Math.max(8, Math.min(anchor.right - picker.offsetWidth, window.innerWidth - picker.offsetWidth - 8)) + 'px';
    }

    function open(button) {
      close();
      current = button;
      const key = current.id;
      current.setAttribute('aria-expanded', 'true');
      picker.setAttribute('aria-labelledby', key);
      picker.replaceChildren(...options[key].map(value => {
        const item = document.createElement('button');
        item.type = 'button';
        item.setAttribute('role', 'menuitemradio');
        item.setAttribute('aria-checked', String(value === preferences[key]));
        item.tabIndex = -1;
        if (names[value]) item.lang = value;
        item.textContent = names[value] || t(value);
        item.onclick = () => {
          preferences[key] = value;
          try { localStorage.setItem('jev.' + key, value); } catch { /* In-memory only. */ }
          close(true);
          apply();
        };
        return item;
      }));
      position();
      picker.inert = false;
      const selected = picker.querySelector('[aria-checked=true]');
      selected.focus({ preventScroll: true });
      picker.scrollTop = Math.max(0, selected.offsetTop + selected.offsetHeight - picker.clientHeight + 5);
    }

    for (const key of Object.keys(options)) {
      const button = document.getElementById(key);
      button.onclick = () => current === button ? close() : open(button);
      button.onkeydown = event => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          open(button);
        }
      };
    }
    picker.onkeydown = event => {
      const items = [...picker.children];
      const n = items.indexOf(document.activeElement);
      const indexes = { ArrowDown: (n + 1) % items.length, ArrowUp: (n + items.length - 1) % items.length, Home: 0, End: items.length - 1 };
      if (event.key === 'Escape' || event.key === 'Tab') close(true);
      if (Object.hasOwn(indexes, event.key)) {
        event.preventDefault();
        items[indexes[event.key]].focus();
      }
    };
    document.addEventListener('pointerdown', event => {
      if (current && !picker.contains(event.target) && !current.contains(event.target)) close();
    });
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, { passive: true });
    window.addEventListener('jobs-language', () => close());
  }

  read();
  window.addEventListener('languagechange', apply);
  window.addEventListener('storage', event => {
    if (['jev.language', 'jev.theme', null].includes(event.key)) read();
  });
  document.addEventListener('DOMContentLoaded', () => {
    apply();
    setupMenus();
  });
  window.JobsUI = { t };
})();
