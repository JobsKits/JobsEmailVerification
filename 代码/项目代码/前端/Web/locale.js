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
    theme: '主题|主題|བཟོ་ལྟ།|Theme|テーマ|Thème|Tema|Design|Тема|테마',
    language: '语言|語言|སྐད་ཡིག|Language|言語|Langue|Idioma|Sprache|Язык|언어',
    light: '白天|白天|འོད་གསལ།|Light|ライト|Clair|Claro|Hell|Светлая|라이트',
    dark: '黑夜|黑夜|མུན་ནག|Dark|ダーク|Sombre|Oscuro|Dunkel|Тёмная|다크',
    system: '跟随系统|跟隨系統|མ་ལག་ལྟར།|System|システムに従う|Système|Sistema|System|Системная|시스템 설정',
    skip: '跳到正文|跳到正文|ནང་དོན་ལ་མཆོང་།|Skip to content|本文に移動|Aller au contenu|Ir al contenido|Zum Inhalt|К содержанию|본문으로 이동',
    console: '邮箱验证总控|信箱驗證總控|གློག་འཕྲིན་ར་སྤྲོད་དོ་དམ།|Email verification|メール認証管理|Vérification des e-mails|Verificación de correo|E-Mail-Verifizierung|Проверка почты|이메일 인증 관리',
    checking: '正在检查会话…|正在檢查工作階段…|ཐུན་ཞིབ་བཤེར་བཞིན་པ།|Checking session…|セッションを確認中…|Vérification de la session…|Verificando sesión…|Sitzung wird geprüft…|Проверка сеанса…|세션 확인 중…',
    account: '管理员账号|管理員帳號|དོ་དམ་པའི་ཐོ་མིང་།|Administrator|管理者アカウント|Compte administrateur|Administrador|Administratorkonto|Администратор|관리자 계정',
    password: '密码|密碼|གསང་གྲངས།|Password|パスワード|Mot de passe|Contraseña|Passwort|Пароль|비밀번호',
    login: '登录总控后台|登入總控後台|དོ་དམ་ལ་འཛུལ།|Sign in|ログイン|Se connecter|Iniciar sesión|Anmelden|Войти|로그인',
    forgotPassword: '忘记密码？|忘記密碼？|གསང་གྲངས་བརྗེད་སོང་ངམ།|Forgot password?|パスワードをお忘れですか？|Mot de passe oublié ?|¿Olvidaste tu contraseña?|Passwort vergessen?|Забыли пароль?|비밀번호를 잊으셨나요?',
    recoverAccess: '找回管理员密码|找回管理員密碼|དོ་དམ་པའི་གསང་གྲངས་བསྐྱར་འཚོལ།|Recover admin access|管理者パスワードの再設定|Récupérer l’accès administrateur|Recuperar acceso de administrador|Admin-Zugang wiederherstellen|Восстановление доступа|관리자 비밀번호 찾기',
    recoveryEmail: '管理员绑定邮箱|管理員綁定信箱|དོ་དམ་པའི་སྦྲེལ་ཡོད་གློག་འཕྲིན།|Linked admin email|登録済みの管理者メールアドレス|E-mail associé au compte administrateur|Correo vinculado al administrador|Hinterlegte Admin-E-Mail-Adresse|Привязанная почта администратора|등록된 관리자 이메일',
    invalidEmail: '请输入有效的邮箱地址。|請輸入有效的電子郵件地址。|ནུས་ལྡན་གྱི་གློག་འཕྲིན་ཁ་བྱང་འཇུག་རོགས།|Enter a valid email address.|正しいメールアドレスを入力してください。|Saisissez une adresse e-mail valide.|Introduce un correo válido.|Bitte eine gültige E-Mail-Adresse eingeben.|Введите действительный адрес почты.|올바른 이메일 주소를 입력하세요.',
    sendCode: '发送验证码|傳送驗證碼|ར་སྤྲོད་ཨང་གྲངས་གཏོང་།|Send code|確認コードを送信|Envoyer le code|Enviar código|Code senden|Отправить код|인증 코드 보내기',
    resendCode: '重新发送|重新傳送|བསྐྱར་གཏོང་།|Resend|再送信|Renvoyer|Reenviar|Erneut senden|Отправить ещё раз|다시 보내기',
    seconds: '{n}秒|{n}秒|སྐར་ཆ་ {n}|{n}s|{n}秒|{n} s|{n} s|{n} s|{n} с|{n}초',
    recoveryCode: '六位验证码|六位驗證碼|ཨང་གྲངས་དྲུག་གི་ར་སྤྲོད་ཨང་།|6-digit code|6 桁の確認コード|Code à 6 chiffres|Código de 6 dígitos|6-stelliger Code|Код из 6 цифр|인증 코드 6자리',
    codeHint: '若邮箱已绑定，你将收到验证码。5 分钟内有效，最多尝试 5 次。|若信箱已綁定，你將收到驗證碼。5 分鐘內有效，最多嘗試 5 次。|གློག་འཕྲིན་སྦྲེལ་ཡོད་ན་ར་སྤྲོད་ཨང་འབྱོར་ངེས། སྐར་མ་ 5 ནང་ཚོད་ལྟ་ཐེངས་ 5 བྱེད་ཆོག|If this email is linked, you’ll receive a code. It expires in 5 minutes. You have 5 attempts.|登録済みのアドレスにコードが届きます。有効期限は 5 分、試行は 5 回までです。|Si cette adresse est associée au compte, vous recevrez un code valable 5 minutes. Vous avez 5 essais.|Si el correo está vinculado, recibirás un código válido durante 5 minutos. Tienes 5 intentos.|Ist die Adresse hinterlegt, erhältst du einen Code. Er gilt 5 Minuten lang für bis zu 5 Versuche.|Если почта привязана, на неё придёт код. Он действует 5 минут. Доступно 5 попыток.|등록된 이메일로 코드가 전송됩니다. 5분 이내에 최대 5회 시도할 수 있습니다.',
    invalidCode: '验证码无效或已过期，请核对或重新申请。|驗證碼無效或已過期，請核對或重新申請。|ར་སྤྲོད་ཨང་ནོར་བའམ་དུས་ཡོལ་འདུག བསྐྱར་བཤེར་རམ་གསར་པ་ཞུ་རོགས།|Invalid or expired code. Check it or request a new one.|コードが無効か期限切れです。確認するか再送信してください。|Code invalide ou expiré. Vérifiez-le ou demandez un nouveau code.|El código no es válido o ha caducado. Revísalo o pide otro.|Code ungültig oder abgelaufen. Bitte prüfen oder neu anfordern.|Код неверен или истёк. Проверьте его или запросите новый.|코드가 유효하지 않거나 만료됐습니다. 확인하거나 다시 요청하세요.',
    newPassword: '新密码|新密碼|གསང་གྲངས་གསར་པ།|New password|新しいパスワード|Nouveau mot de passe|Nueva contraseña|Neues Passwort|Новый пароль|새 비밀번호',
    confirmPassword: '确认新密码|確認新密碼|གསང་གྲངས་གསར་པ་ཡང་བསྐྱར་འཇུག|Confirm new password|新しいパスワードを再入力|Confirmer le nouveau mot de passe|Confirmar nueva contraseña|Neues Passwort bestätigen|Повторите новый пароль|새 비밀번호 확인',
    clearField: '清除|清除|སེལ་བ།|Clear|クリア|Effacer|Borrar|Leeren|Очистить|지우기',
    showField: '显示|顯示|མངོན་པ།|Show|表示|Afficher|Mostrar|Anzeigen|Показать|표시',
    hideField: '隐藏|隱藏|སྦ་བ།|Hide|非表示|Masquer|Ocultar|Ausblenden|Скрыть|숨기기',
    passwordShort: '新密码至少需要 16 个字符，还差 {n} 个。|新密碼至少需要 16 個字元，還差 {n} 個。|གསང་གྲངས་གསར་པར་མ་མཐའ་ཡང་ཡིག་འབྲུ་ 16 དགོས། ད་དུང་ཡིག་འབྲུ་ {n} དགོས།|Your new password needs at least 16 characters. Add {n} more.|新しいパスワードは 16 文字以上です。あと {n} 文字入力してください。|Le nouveau mot de passe doit contenir au moins 16 caractères. Ajoutez-en encore {n}.|La nueva contraseña debe tener al menos 16 caracteres. Añade {n} más.|Das neue Passwort muss mindestens 16 Zeichen lang sein. Noch {n} eingeben.|Новый пароль должен содержать минимум 16 символов. Добавьте ещё {n}.|새 비밀번호는 16자 이상이어야 합니다. {n}자 더 입력하세요.',
    passwordRules: '请输入 16～128 个字符，不能全为空白，也不能使用当前密码或初始密码。|請輸入 16～128 個字元，不能全為空白，也不能使用目前或初始密碼。|ཡིག་འབྲུ་ 16 ནས་ 128 བར་འཇུག སྟོང་ཆ་ཁོ་ནའམ་ད་ལྟ་དང་ཐོག་མའི་གསང་གྲངས་སྤྱོད་མི་ཆོག|Use 16–128 characters, including a non-space character. Choose a password different from the current and initial passwords.|16～128 文字で、空白以外の文字を含めてください。現在のパスワードと初期パスワードは使えません。|Utilisez 16 à 128 caractères, dont au moins un autre qu’un espace. Évitez les mots de passe actuel et initial.|Usa entre 16 y 128 caracteres, al menos uno distinto de un espacio. No uses la contraseña actual ni la inicial.|16–128 Zeichen, davon mindestens ein Nicht-Leerzeichen. Das aktuelle und das ursprüngliche Passwort sind nicht zulässig.|От 16 до 128 символов, не только пробелы. Нельзя использовать текущий или исходный пароль.|공백 외 문자를 포함해 16~128자로 입력하세요. 현재 비밀번호와 초기 비밀번호는 사용할 수 없습니다.',
    passwordMismatch: '两次输入的密码不一致。|兩次輸入的密碼不一致。|གསང་གྲངས་གཉིས་མི་མཐུན།|The passwords don’t match.|パスワードが一致しません。|Les mots de passe ne correspondent pas.|Las contraseñas no coinciden.|Die Passwörter stimmen nicht überein.|Пароли не совпадают.|비밀번호가 일치하지 않습니다.',
    resetPassword: '重置密码|重設密碼|གསང་གྲངས་བསྐྱར་སྒྲིག|Reset password|パスワードを再設定|Réinitialiser le mot de passe|Restablecer contraseña|Passwort zurücksetzen|Сбросить пароль|비밀번호 재설정',
    resetSuccess: '密码已重置，请使用新密码登录。|密碼已重設，請使用新密碼登入。|གསང་གྲངས་བསྐྱར་སྒྲིག་ཟིན། གསང་གྲངས་གསར་པས་འཛུལ་རོགས།|Password reset. Sign in with your new password.|パスワードを再設定しました。新しいパスワードでログインしてください。|Mot de passe réinitialisé. Connectez-vous avec le nouveau mot de passe.|Contraseña restablecida. Inicia sesión con la nueva contraseña.|Passwort geändert. Melde dich mit dem neuen Passwort an.|Пароль изменён. Войдите с новым паролем.|비밀번호가 재설정됐습니다. 새 비밀번호로 로그인하세요.',
    password_reset: '重置管理员密码|重設管理員密碼|དོ་དམ་པའི་གསང་གྲངས་བསྐྱར་སྒྲིག|Admin password reset|管理者パスワード再設定|Réinitialisation du mot de passe administrateur|Restablecimiento de contraseña de administrador|Admin-Passwort zurückgesetzt|Сброс пароля администратора|관리자 비밀번호 재설정',
    recoveryUnavailable: '找回密码功能未启用或暂不可用，请联系部署者。|找回密碼功能尚未啟用或暫時無法使用，請聯絡部署者。|གསང་གྲངས་བསྐྱར་འཚོལ་ཁ་ཕྱེ་མེད་པའམ་གནས་སྐབས་སྤྱོད་མི་ཐུབ། སྒྲིག་མཁན་ལ་འབྲེལ་བ་གནང་།|Password recovery is disabled or unavailable. Contact the person who deployed this service.|パスワードの再設定が無効か、一時的に利用できません。導入担当者にお問い合わせください。|La récupération est désactivée ou indisponible. Contactez la personne qui a déployé ce service.|La recuperación está desactivada o no disponible. Contacta con quien desplegó el servicio.|Passwortwiederherstellung deaktiviert oder nicht verfügbar. Wende dich an den Betreiber.|Восстановление отключено или недоступно. Обратитесь к тому, кто развернул сервис.|비밀번호 찾기가 비활성화되었거나 사용할 수 없습니다. 배포 담당자에게 문의하세요.',
    recoveryLimited: '操作过于频繁，请稍后重试。|操作過於頻繁，請稍後重試。|རེ་ཞུ་མང་དྲགས། རྗེས་སུ་བསྐྱར་གནང་རོགས།|Too many attempts. Try again later.|試行回数が多すぎます。しばらくしてからお試しください。|Trop de tentatives. Réessayez plus tard.|Demasiados intentos. Inténtalo más tarde.|Zu viele Versuche. Bitte später erneut versuchen.|Слишком много попыток. Повторите позже.|요청이 너무 많습니다. 잠시 후 다시 시도하세요.',
    backToLogin: '返回登录|返回登入|འཛུལ་སྒོར་ལོག|Back to sign in|ログインに戻る|Retour à la connexion|Volver al inicio de sesión|Zurück zur Anmeldung|Вернуться ко входу|로그인으로 돌아가기',
    logout: '退出|登出|ཕྱིར་ཐོན།|Sign out|ログアウト|Déconnexion|Salir|Abmelden|Выйти|로그아웃',
    limited: '尝试次数过多，请稍后再登录。|嘗試次數過多，請稍後再登入。|ཚོད་ལྟ་མང་དྲགས། རྗེས་སུ་ཡང་ཚོད་ལྟ་བྱོས།|Too many attempts. Try again later.|しばらくしてから再度ログインしてください。|Trop de tentatives. Réessayez plus tard.|Demasiados intentos. Prueba más tarde.|Zu viele Versuche. Später versuchen.|Слишком много попыток. Повторите позже.|시도 횟수를 초과했습니다. 나중에 다시 시도하세요.',
    discard: '放弃未保存的更改并退出？|放棄未儲存的變更並登出？|ཉར་མེད་པ་དོར་ནས་ཕྱིར་ཐོན་ནམ།|Discard edits and sign out?|変更を破棄してログアウトしますか？|Annuler les modifications et se déconnecter ?|¿Descartar los cambios y salir?|Änderungen verwerfen und abmelden?|Отменить изменения и выйти?|변경을 취소하고 로그아웃할까요?',
    denied: '请核对账号和密码后重试。|請核對帳號和密碼後重試。|ཐོ་མིང་དང་གསང་གྲངས་བཤེར་རོགས།|Check your username and password.|アカウントとパスワードを確認してください。|Vérifiez vos identifiants.|Revisa tus credenciales.|Anmeldedaten prüfen.|Проверьте имя и пароль.|계정과 비밀번호를 확인하세요.',
    expired: '会话已过期，请重新登录。|工作階段已逾時，請重新登入。|ཐུན་གྱི་དུས་ཡོལ་བས་ཡང་འཛུལ་རོགས།|Session expired. Sign in again.|再度ログインしてください。|Session expirée. Reconnectez-vous.|Sesión caducada. Vuelve a entrar.|Sitzung abgelaufen. Erneut anmelden.|Сеанс истёк. Войдите заново.|세션이 만료되었습니다. 다시 로그인하세요.',
    failedLogout: '退出未确认，请重试。|登出未確認，請重試。|ཕྱིར་ཐོན་མ་ཐུབ། ཡང་ཚོད་ལྟ་བྱེད་རོགས།|Sign-out unconfirmed. Retry.|ログアウトを再試行してください。|Réessayez de vous déconnecter.|Vuelve a intentar salir.|Abmeldung erneut versuchen.|Попробуйте выйти ещё раз.|로그아웃을 다시 시도하세요.',
    network: '暂时无法连接，请稍后重试。|暫時無法連線，請稍後重試。|སྦྲེལ་མ་ཐུབ། རྗེས་སུ་ཡང་ཚོད་ལྟ་བྱེད་རོགས།|Connection failed. Try again later.|しばらくしてから再試行してください。|Connexion impossible. Réessayez plus tard.|Error de conexión. Inténtalo de nuevo.|Verbindung fehlgeschlagen. Später erneut versuchen.|Нет связи. Повторите позже.|연결할 수 없습니다. 나중에 다시 시도하세요.',
    stale: '刷新失败，当前状态未知。下方保留上次数据。|重新整理失敗，狀態未知。顯示上次資料。|གནས་སྟངས་མི་ཤེས། སྔོན་གྱི་གཞི་གྲངས་ཡིན།|Status unknown. Showing the last snapshot.|更新失敗。前回のデータを表示中です。|État inconnu. Dernières données affichées.|Estado desconocido. Se muestran datos anteriores.|Status unbekannt. Letzte Daten angezeigt.|Состояние неизвестно. Показаны прошлые данные.|상태를 알 수 없습니다. 이전 데이터를 표시합니다.',
    refresh: '刷新|重新整理|གསར་སྒྱུར།|Refresh|更新|Actualiser|Actualizar|Aktualisieren|Обновить|새로고침',
    poll: '每 30 秒刷新|每 30 秒更新|སྐར་ཆ་ 30 རེར་གསར་སྒྱུར།|Every 30 s|30秒ごとに更新|Toutes les 30 s|Cada 30 s|Alle 30 Sek.|Каждые 30 с|30초마다 갱신',
    primary: '首选通道|首選通道|ཐོག་མའི་བརྒྱུད་ལམ།|Preferred|優先経路|Canal préféré|Preferido|Bevorzugt|Основной канал|기본 채널',
    next: '预计下次使用|預計下次使用|རྗེས་མའི་བརྒྱུད་ལམ།|Next eligible|次の送信候補|Prochain canal|Siguiente canal|Nächster Kanal|Следующий канал|다음 채널',
    latest: '最近一次发信受理|最近一次發信受理|ཐ་མར་ངོས་ལེན་བྱས་པ།|Last accepted send|直近の送信受付|Dernier envoi accepté|Último envío aceptado|Zuletzt angenommen|Последняя приёмка|최근 발송 접수',
    offline: '暂无可用通道|暫無可用通道|བརྒྱུད་ལམ་མེད།|No channel available|利用可能な経路なし|Aucun canal disponible|Sin canales disponibles|Kein Kanal verfügbar|Нет доступных каналов|사용 가능한 채널 없음',
    routing: '发信通道|寄信通道|འཕྲིན་གཏོང་ལམ།|Sending channels|送信経路|Canaux d’envoi|Canales de envío|Versandkanäle|Каналы отправки|발송 채널',
    automatic: '自动切换|自動切換|རང་འགུལ་བརྗེ་སྒྱུར།|Auto-switch|自動切替|Bascule auto|Cambio automático|Automatisch wechseln|Автопереход|자동 전환',
    order: '通道优先级|通道優先順序|རིམ་པ།|Attempt order|試行順序|Ordre d’essai|Orden de envío|Reihenfolge|Порядок попыток|시도 순서',
    enabled: '启用|啟用|ཁ་ཕྱེ།|Enabled|有効|Actif|Activo|Aktiv|Включён|사용',
    status: '当前状态|目前狀態|གནས་སྟངས།|Current status|現在の状態|État actuel|Estado actual|Aktueller Status|Состояние|현재 상태',
    usage: '今日用量 (UTC)|今日用量 (UTC)|དེ་རིང་སྤྱད་པ། (UTC)|Today (UTC)|本日の使用量 (UTC)|Utilisation (UTC)|Uso de hoy (UTC)|Heute (UTC)|Сегодня (UTC)|오늘 사용량 (UTC)',
    limit: '每日上限|每日上限|ཉིན་རེའི་ཚད།|Daily limit|日次上限|Limite par jour|Límite diario|Tageslimit|Лимит в день|일일 한도',
    lastResult: '最近结果|最近結果|ཐ་མའི་འབྲས་བུ།|Last result|直近の結果|Dernier résultat|Último resultado|Letztes Ergebnis|Итог|최근 결과',
    missing: '未配置|未設定|སྒྲིག་མེད།|Not configured|未設定|Non configuré|Sin configurar|Nicht eingerichtet|Не настроен|미설정',
    disabled: '已停用|已停用|བཀག་ཟིན།|Disabled|無効|Désactivé|Inactivo|Deaktiviert|Отключён|꺼짐',
    ready: '可用|可用|སྤྱོད་ཆོག|Available|利用可能|Disponible|Disponible|Verfügbar|Доступен|사용 가능',
    blocked: '暂停至|暫停至|བཀག་ཡུན།|Paused until|停止期限|Suspendu jusqu’au|Pausa hasta|Pausiert bis|Пауза до|일시 중지 기한',
    save: '保存更改|儲存變更|ཉར་ཚགས།|Save changes|変更を保存|Enregistrer|Guardar cambios|Speichern|Сохранить|저장',
    revert: '撤销更改|復原變更|ཕྱིར་འཐེན།|Discard edits|変更を破棄|Annuler|Descartar|Verwerfen|Отменить|변경 취소',
    unsaved: '更改尚未保存|變更尚未儲存|ཉར་མེད།|Unsaved changes|未保存の変更|Modifications non enregistrées|Cambios sin guardar|Nicht gespeichert|Есть изменения|저장되지 않은 변경 사항',
    conflict: '配置已被修改。请先撤销更改，再按最新配置编辑。|設定已變更。請先復原變更，再重新編輯。|སྒྲིག་འགོད་བརྗེས་ཟིན། ཕྱིར་འཐེན་ནས་ཡང་བཟོ་རོགས།|Settings changed elsewhere. Discard edits and review the new settings.|他の変更があります。変更を破棄して再編集してください。|Configuration modifiée ailleurs. Annulez puis vérifiez les réglages.|La configuración cambió. Descarta los cambios y revísala.|Einstellungen geändert. Entwurf verwerfen und neu prüfen.|Настройки изменены. Отмените правки и проверьте снова.|설정이 변경되었습니다. 변경을 취소한 뒤 다시 확인하세요.',
    invalidRoute: '请选择已配置的首选通道并启用，每日上限为 1 至 100000 的整数。|請啟用首選通道，並將每日上限設為 1 至 100000 的整數。|ཐོག་མའི་ལམ་ཁ་ཕྱེ་ནས་ཚད་ 1 ནས་ 100000 བར་འཇོག་རོགས།|Enable the preferred channel. Use whole limits from 1 to 100000.|優先経路を有効にし、上限は1〜100000の整数にしてください。|Activez le canal préféré. Limites entières de 1 à 100000.|Activa el canal preferido. Usa límites enteros de 1 a 100000.|Bevorzugten Kanal aktivieren. Ganze Werte von 1 bis 100000.|Включите основной канал. Лимит от 1 до 100000, целое число.|기본 채널을 켜고 1~100000 사이의 정수를 입력하세요.',
    saveFailed: '无法确认保存结果，请刷新后核对配置。|無法確認儲存結果，請重新整理後核對設定。|ཉར་བ་ངེས་མེད། གསར་སྒྱུར་ནས་བཤེར་རོགས།|Save unconfirmed. Refresh to check settings.|保存結果を確認できません。更新してください。|Enregistrement non confirmé. Actualisez pour vérifier.|Guardado sin confirmar. Actualiza para comprobar.|Speichern unbestätigt. Zur Prüfung aktualisieren.|Сохранение не подтверждено. Обновите данные.|저장 여부를 확인할 수 없습니다. 새로고침하세요.',
    apps: '业务概览|業務概覽|ལས་སྒོའི་སྤྱི་ཁོག|Applications|アプリ一覧|Applications|Aplicaciones|Anwendungen|Приложения|서비스 개요',
    today: '今日统计 (UTC)|今日統計 (UTC)|དེ་རིང་། (UTC)|Today (UTC)|本日 (UTC)|Aujourd’hui (UTC)|Hoy (UTC)|Heute (UTC)|Сегодня (UTC)|오늘 (UTC)',
    app: '业务|業務|ལས་སྒོ།|App|アプリ|Appli|App|App|Сервис|서비스',
    requests: '请求|請求|རེ་ཞུ།|Requests|リクエスト|Demandes|Solicitudes|Anfragen|Запросы|요청',
    events: '最近事件|最近事件|ཉེ་བའི་དོན་རྐྱེན།|Recent events|最近のイベント|Événements récents|Eventos recientes|Letzte Ereignisse|Недавние события|최근 이벤트',
    search: '搜索业务、通道或请求编号…|搜尋業務、通道或請求編號…|ལས་སྒོ་དང་ལམ་འཚོལ།|App, channel or request ID…|アプリ、経路、リクエストID…|Appli, canal ou identifiant…|App, canal o identificador…|App, Kanal oder Anfrage-ID…|Сервис, канал или ID…|서비스, 채널, 요청 ID 검색…',
    time: '本地时间|本地時間|ས་གནས་དུས་ཚོད།|Local time|現地時間|Heure locale|Hora local|Ortszeit|Местное время|현지 시간',
    channel: '通道|通道|བརྒྱུད་ལམ།|Channel|経路|Canal|Canal|Kanal|Канал|채널',
    type: '动作|動作|བྱ་བ།|Action|操作|Action|Acción|Aktion|Действие|작업',
    result: '结果|結果|འབྲས་བུ།|Result|結果|Résultat|Resultado|Ergebnis|Результат|결과',
    empty: '暂无记录|暫無紀錄|ཟིན་ཐོ་མེད།|No records yet|記録なし|Aucun enregistrement|Sin registros|Keine Einträge|Записей пока нет|기록 없음',
    clear: '清除筛选|清除篩選|འཚག་ཆས་སེལ།|Clear filter|絞り込みを解除|Effacer le filtre|Borrar filtro|Filter löschen|Сбросить фильтр|필터 지우기',
    send: '发信|寄信|གཏོང་།|Send|送信|Envoi|Envío|Versand|Отправка|발송',
    verify: '验证|驗證|ར་སྤྲོད།|Verify|認証|Vérification|Verificar|Prüfung|Проверка|인증',
    consume: '领取|領取|ལེན།|Claim|受け取り|Retrait|Recoger|Abruf|Получение|수령',
    switch: '切换|切換|བརྗེ་སྒྱུར།|Switch|切替|Bascule|Cambio|Wechsel|Переход|전환',
    sent: '已受理|已受理|ངོས་ལེན་བྱས།|Accepted|受付済み|Accepté|Aceptado|Angenommen|Принято|접수됨',
    quota: '额度用尽|額度用盡|ཚད་རྫོགས།|Limit reached|上限到達|Limite atteinte|Sin cuota|Limit erreicht|Лимит исчерпан|한도 소진',
    unavailable: '不可用|無法使用|སྤྱོད་མི་ཐུབ།|Unavailable|利用不可|Indisponible|No disponible|Nicht verfügbar|Недоступно|사용 불가',
    rejected: '已拒绝|已拒絕|ངོས་ལེན་བྱས་མེད།|Rejected|拒否|Refusé|Rechazado|Abgelehnt|Отклонено|거부됨',
    unknown: '未知|未知|མི་ཤེས།|Unknown|不明|Inconnu|Desconocido|Unbekannt|Неизвестно|알 수 없음',
    verified: '已验证|已驗證|ར་སྤྲོད་ཟིན།|Verified|認証済み|Vérifié|Verificado|Bestätigt|Подтверждено|인증됨',
    consumed: '已领取|已領取|ལེན་ཟིན།|Claimed|受取済み|Retiré|Recogido|Abgerufen|Получено|수령됨',
    updated: '已保存|已儲存|ཉར་ཟིན།|Saved|保存済み|Enregistré|Guardado|Gespeichert|Сохранено|저장됨',
    fallback: '已切至备用|已切至備用|ཟུར་གྲབས་ལ་བརྗེས།|Fallback|予備に切替|Relais|Respaldo|Ersatzkanal|Резерв|대체 발송',
    locked: '已锁定|已鎖定|ཟྭ་བརྒྱབ།|Locked|ロック|Verrouillé|Bloqueado|Gesperrt|Блокировка|잠김',
    failed: '失败|失敗|ཕམ་པ།|Failed|失敗|Échec|Error|Fehler|Ошибка|실패',
    ask: '确认你的邮箱|確認你的信箱|གློག་འཕྲིན་ར་སྤྲོད།|Verify your email|メールアドレスの確認|Confirmez votre adresse|Verifica tu correo|E-Mail bestätigen|Подтвердите почту|이메일 확인',
    askHint: '如果这次验证由你发起，请点击确认。否则请直接关闭此页。|如果這次驗證由你發起，請按下確認。否則請直接關閉此頁。|རང་གིས་རེ་ཞུ་བྱས་ཡོད་ན་གཏན་འཁེལ་བྱེད་རོགས། དེ་མིན་ཤོག་ངོས་འདི་སྒོ་རྒྱོབ།|Confirm only if you requested this verification. Otherwise, close this page.|ご自身で申請した場合のみ確認してください。心当たりがなければ閉じてください。|Confirmez uniquement si vous avez fait cette demande. Sinon, fermez cette page.|Confirma solo si lo has solicitado. Si no, cierra esta página.|Nur auf eigene Anfrage bestätigen. Sonst diese Seite schließen.|Подтвердите, только если вы запросили проверку. Иначе закройте страницу.|직접 요청하신 경우에만 확인하세요. 아니라면 이 페이지를 닫으세요.',
    confirm: '确认邮箱|確認信箱|གཏན་འཁེལ།|Confirm email|確認する|Confirmer|Confirmar|Bestätigen|Подтвердить|이메일 인증',
    pending: '正在验证…|正在驗證…|ར་སྤྲོད་བཞིན་པ།|Verifying…|認証中…|Vérification…|Verificando…|Wird geprüft…|Проверка…|인증 중…',
    pendingHint: '请稍候。|請稍候。|སྒུག་རོགས།|Please wait.|お待ちください。|Veuillez patienter.|Espera un momento.|Bitte warten.|Подождите.|잠시 기다려 주세요.',
    success: '邮箱已验证|信箱已驗證|ར་སྤྲོད་ཟིན།|Email verified|認証完了|Adresse vérifiée|Correo verificado|E-Mail bestätigt|Почта подтверждена|이메일 인증 완료',
    successHint: '请回到发起验证的应用继续操作。|請回到發起驗證的應用程式繼續操作。|མཉེན་ཆས་སྔོན་མར་ལོག་ནས་མུ་མཐུད་རོགས།|Return to the original app to continue.|元のアプリに戻って操作を続けてください。|Revenez à votre application pour continuer.|Vuelve a la aplicación para continuar.|Zur ursprünglichen App zurückkehren.|Вернитесь в приложение, чтобы продолжить.|원래 앱으로 돌아가 계속하세요.',
    invalid: '链接已失效或不完整|連結已失效或不完整|སྦྲེལ་ཐག་ནུས་མེད།|Link invalid or expired|リンクが無効か期限切れです|Lien invalide ou expiré|Enlace no válido o caducado|Link ungültig oder abgelaufen|Ссылка недействительна|유효하지 않거나 만료된 링크',
    invalidHint: '请回到原应用查看验证状态，必要时重新发送邮件。|請回到原應用程式查看驗證狀態，必要時重新寄信。|མཉེན་ཆས་སུ་གནས་སྟངས་ཞིབ་བཤེར་བྱོས། དགོས་ན་ཡང་བསྐུར་རོགས།|Check the original app and request a new email if needed.|元のアプリで状態を確認し、必要なら再送してください。|Vérifiez l’état dans votre application et demandez un nouvel e-mail si nécessaire.|Comprueba el estado en la aplicación y solicita otro correo si hace falta.|Status in der App prüfen und bei Bedarf eine neue E-Mail anfordern.|Проверьте статус в приложении и при необходимости запросите новое письмо.|앱에서 상태를 확인하고 필요하면 새 메일을 요청하세요.',
    retry: '暂时无法确认结果|暫時無法確認結果|འབྲས་བུ་གསལ་པོ་མེད།|Result unavailable|結果を確認できません|Résultat indisponible|Resultado no disponible|Ergebnis unbekannt|Результат неизвестен|결과를 확인할 수 없습니다',
    retryHint: '请先在原应用查看状态。若仍未验证，可稍后重试。|請先在原應用程式查看狀態，若仍未驗證可稍後重試。|མཉེན་ཆས་སུ་གནས་སྟངས་བལྟས་ནས་རྗེས་སུ་ཡང་ཚོད་ལྟ་བྱོས།|Check the original app first. Retry later if still unverified.|元のアプリで未確認の場合は後で再試行してください。|Vérifiez dans votre application avant de réessayer.|Consulta la aplicación antes de volver a intentarlo.|Status in der App prüfen. Bei Bedarf später erneut versuchen.|Проверьте статус в приложении и при необходимости повторите позже.|앱에서 상태를 먼저 확인한 뒤 필요하면 다시 시도하세요.',
    retryButton: '重试|重試|ཡང་ཚོད་ལྟ།|Retry|再試行|Réessayer|Reintentar|Erneut versuchen|Повторить|다시 시도'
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
      picker.querySelector('[aria-checked=true]').focus({ preventScroll: true });
      picker.querySelector('[aria-checked=true]').scrollIntoView({ block: 'nearest' });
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
    window.addEventListener('scroll', () => close(), { passive: true });
    window.addEventListener('jobs-language', () => close());
  }

  async function request(url, method = 'GET', body, expectedStatus) {
    const response = await fetch(url, {
      method, cache: 'no-store', mode: 'same-origin', redirect: 'error',
      credentials: url.startsWith('/admin/') ? 'same-origin' : 'omit',
      signal: AbortSignal.timeout(12000),
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined
    });
    if (!response.ok || (expectedStatus && response.status !== expectedStatus)) {
      throw Object.assign(new Error(), { status: response.status });
    }
    return response.json();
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
  window.JobsUI = { t, request };
})();
