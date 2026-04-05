/**
 * app.js  ─  ゲームロジック・画面制御
 *
 * 構成:
 *   GameState  - ゲームの状態を管理するオブジェクト
 *   Renderer   - DOM操作・画面描画をまとめたオブジェクト
 *   Game       - ゲームの進行を制御するメインオブジェクト
 */

// ─────────────────────────────────────────────────────────────
// 音声エンジン: Standard（ブラウザ speechSynthesis）
// ─────────────────────────────────────────────────────────────
const StandardEngine = {
  supported: typeof speechSynthesis !== "undefined",
  _voice: null,
  _jaVoices: [],

  init() {
    if (!this.supported) return;
    this._pickVoice();
    speechSynthesis.addEventListener("voiceschanged", () => this._pickVoice());
    setTimeout(() => { if (!this._voice) this._pickVoice(); }, 500);
  },

  speak(text, { slow = false } = {}) {
    return new Promise((resolve) => {
      if (!this.supported) { resolve(); return; }
      if (speechSynthesis.paused) speechSynthesis.resume();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = "ja-JP";
      if (this._voice) utter.voice = this._voice;
      utter.rate   = slow ? 0.82 : 0.95;
      utter.pitch  = 1.05;
      utter.volume = 1.0;
      utter.onend   = () => resolve();
      utter.onerror = () => resolve();
      speechSynthesis.speak(utter);
    });
  },

  stop() {
    if (this.supported) speechSynthesis.cancel();
  },

  _pickVoice() {
    const voices = speechSynthesis.getVoices();
    this._jaVoices = voices.filter(v => /ja[-_]JP/i.test(v.lang));
    const premium = this._jaVoices.find(v => /premium|enhanced|natural/i.test(v.name));
    const google  = this._jaVoices.find(v => /google/i.test(v.name));
    this._voice = premium || google || this._jaVoices[0] || null;
  },
};

// ─────────────────────────────────────────────────────────────
// SpeechManager — 音声コントローラー（ブラウザ speechSynthesis のみ）
//
// mode: "off" | "standard"
// ─────────────────────────────────────────────────────────────
const SpeechManager = {
  mode: "standard",   // "off" | "standard"
  _currentText: "",
  _busy: false,

  // ── 公開API ──────────────────────────────────────────────

  speak(text) {
    if (this.mode === "off") return;
    this.stop();
    this._currentText = text;
    const clean = this._sanitize(text);
    this._diag(`speak: "${clean.slice(0,25)}…"`);
    this._dispatchSpeak(clean);
  },

  stop() {
    this._busy = false;
    StandardEngine.stop();
  },

  replay() {
    if (this.mode === "off" || !this._currentText) return;
    this.speak(this._currentText);
  },

  setMode(newMode) {
    this.stop();
    this.mode = newMode;
    this._updateModeUI();
    this._diag("mode → " + newMode);
  },

  /** ペルソナに応じた speechStyle を自動適用 */
  applyPersonaVoice(personaKey) {
    if (typeof PERSONA_META === "undefined") return;
    const meta = PERSONA_META[personaKey];
    if (!meta) return;
    this._currentPersonaKey = personaKey;
    this._speechStyle = meta.speechStyle || "default";
    this._diag(`自動適用: ${meta.name} → style=${this._speechStyle}`);
  },

  _currentPersonaKey: null,
  _speechStyle: "default",

  // ── 初期化 ──────────────────────────────────────────────

  async init() {
    StandardEngine.init();
    this._diag(`init: standard=${StandardEngine.supported}`);
    if (!StandardEngine.supported) {
      this.mode = "off";
    }
    this._buildModeUI();
    this._updateModeUI();
  },

  // ── 内部: 再生振り分け ──────────────────────────────────

  async _dispatchSpeak(text) {
    this._busy = true;
    await StandardEngine.speak(text);
    this._busy = false;
  },

  // ── テキスト整形 ───────────────────────────────────────

  /** 整形（記号を読点・句点に変換） */
  _sanitize(text) {
    return text
      .replace(/[「」『』【】《》〈〉（）()]/g, "")
      .replace(/[…]{1,}/g, "、")
      .replace(/[・]/g, "")
      .replace(/[！!]{1,}/g, "。")
      .replace(/[？?]{1,}/g, "。")
      .replace(/\s+/g, " ")
      .trim();
  },

  // ── UI: モード選択 ─────────────────────────────────────

  _buildModeUI() {
    const container = document.getElementById("speech-controls");
    if (!container) return;

    container.innerHTML = `
      <select id="speech-mode-select" class="speech-mode-select">
        <option value="off">🔇 オフ</option>
        <option value="standard">🔊 標準</option>
      </select>
      <button id="speech-replay" class="speech-btn speech-btn-replay" aria-label="もう一度読む" title="もう一度読む">↩ もう一度</button>
    `;

    document.getElementById("speech-mode-select")?.addEventListener("change", (e) => {
      this.setMode(e.target.value);
    });
    document.getElementById("speech-replay")?.addEventListener("click", () => this.replay());
  },

  _updateModeUI() {
    const modeSel = document.getElementById("speech-mode-select");
    if (modeSel) modeSel.value = this.mode;
  },

  // ── 診断ログ ──────────────────────────────────────────

  _diag(msg) {
    console.log("[Speech] " + msg);
  },

  // ── 後方互換 ──────────────────────────────────────────

  toggle() {
    this.setMode(this.mode === "off" ? "standard" : "off");
  },

  get enabled() { return this.mode !== "off"; },
  get supported() { return StandardEngine.supported; },
};

// ─────────────────────────────────────────────────────────────
// ペルソナ定義（ファイルスコープ — 全スクリプトからアクセス可能）
// ─────────────────────────────────────────────────────────────
const PERSONA_TAKAHASHI = {
  id: "M50", name: "高橋 信夫さん", avatarIcon: "🧑", description: "50代男性・会社員",
  scenarios: typeof SCENARIOS !== "undefined" ? SCENARIOS : [],
  phases:    typeof PHASES    !== "undefined" ? PHASES    : [],
  endings:   typeof ENDINGS   !== "undefined" ? ENDINGS   : [],
};

/* 安全登録: シナリオ未読み込みの変数は無視する */
const _reg = (() => {
  const m = {};
  return { add(key, varName) { try { const v = eval(varName); if (v) m[key] = v; } catch {} }, map: m };
})();
_reg.add("m20_beginner",      "PERSONA_YOSHIDA");
_reg.add("m20_intermediate",  "PERSONA_M20_INTERMEDIATE");
_reg.add("m20_advanced",      "PERSONA_M20_ADVANCED");
_reg.add("f20_beginner",      "PERSONA_MORI");
_reg.add("f20_intermediate",  "PERSONA_F20_INTERMEDIATE");
_reg.add("f20_advanced",      "PERSONA_F20_ADVANCED");
_reg.add("m30_beginner",      "PERSONA_TANAKA");
_reg.add("m30_intermediate",  "PERSONA_M30_INTERMEDIATE");
_reg.add("m30_advanced",      "PERSONA_M30_ADVANCED");
_reg.add("f30_beginner",      "PERSONA_F30_BEGINNER");
_reg.add("f30_intermediate",  "PERSONA_KONO");
_reg.add("f30_advanced",      "PERSONA_F30_ADVANCED");
_reg.add("m40_beginner",      "PERSONA_M40_BEGINNER");
_reg.add("m40_intermediate",  "PERSONA_SATO");
_reg.add("m40_advanced",      "PERSONA_M40_ADVANCED");
_reg.add("f40_beginner",      "PERSONA_F40_BEGINNER");
_reg.add("f40_intermediate",  "PERSONA_WATANABE");
_reg.add("f40_advanced",      "PERSONA_F40_ADVANCED");
_reg.add("m50_beginner",      "PERSONA_TAKAHASHI");
_reg.add("m50_intermediate",  "PERSONA_M50_INTERMEDIATE");
_reg.add("m50_advanced",      "PERSONA_M50_ADVANCED");
_reg.add("f50_beginner",      "PERSONA_F50_BEGINNER");
_reg.add("f50_intermediate",  "PERSONA_MATSUDA");
_reg.add("f50_advanced",      "PERSONA_F50_ADVANCED");
_reg.add("m60_beginner",      "PERSONA_M60_BEGINNER");
_reg.add("m60_intermediate",  "PERSONA_M60_INTERMEDIATE");
_reg.add("m60_advanced",      "PERSONA_ITO");
_reg.add("f60_beginner",      "PERSONA_F60_BEGINNER");
_reg.add("f60_intermediate",  "PERSONA_NAKAMURA");
_reg.add("f60_advanced",      "PERSONA_F60_ADVANCED");
_reg.add("m70_beginner",      "PERSONA_M70_BEGINNER");
_reg.add("m70_intermediate",  "PERSONA_M70_INTERMEDIATE");
_reg.add("m70_advanced",      "PERSONA_KOBAYASHI");
_reg.add("f70_beginner",      "PERSONA_F70_BEGINNER");
_reg.add("f70_intermediate",  "PERSONA_YAMADA");
_reg.add("f70_advanced",      "PERSONA_F70_ADVANCED");
_reg.add("m80_beginner",      "PERSONA_M80_BEGINNER");
_reg.add("m80_intermediate",  "PERSONA_M80_INTERMEDIATE");
_reg.add("m80_advanced",      "PERSONA_M80_ADVANCED");
_reg.add("f80_beginner",      "PERSONA_F80_BEGINNER");
_reg.add("f80_intermediate",  "PERSONA_F80_INTERMEDIATE");
_reg.add("f80_advanced",      "PERSONA_F80_ADVANCED");
const PERSONAS = _reg.map;

// ─────────────────────────────────────────────────────────────
// ゲーム状態管理
// ─────────────────────────────────────────────────────────────
const GameState = {
  trust: 25,           // 信頼度（初期値・0〜100）
  understanding: 20,   // 理解度（初期値・0〜100）
  awareness: 15,       // 課題把握度（初期値・0〜100）

  currentIndex: 0,     // 現在の問題インデックス
  answers: [],         // 選択履歴
  isAnswered: false,   // 現在の問題に回答済みか
  currentPhase: null,  // 現在表示中のフェーズID

  // 選択品質カウンター（採点ペナルティ用）
  _goodCount: 0,
  _neutralCount: 0,
  _badCount: 0,

  // ペルソナ（お客さま）選択
  activePersona: null,
  scenarios: null,
  phases: null,
  endings: null,

  setPersona(persona) {
    this.activePersona = persona;
    this.scenarios     = persona.scenarios;
    this.phases        = persona.phases;
    this.endings       = persona.endings;
    // アバター名を更新
    const labelEl = document.getElementById("avatar-label");
    if (labelEl) labelEl.textContent = persona.name;
  },

  addEffect(effects) {
    this.trust         = clamp(this.trust         + (effects.trust         || 0), 0, 100);
    this.understanding = clamp(this.understanding + (effects.understanding || 0), 0, 100);
    this.awareness     = clamp(this.awareness     + (effects.awareness     || 0), 0, 100);
  },

  finalScore() {
    const base = Math.round((this.trust + this.understanding + this.awareness) / 3);
    // bad選択は1問あたり4点減、neutral過多（4問目以降）は1問2点減
    const badPenalty     = this._badCount * 4;
    const neutralPenalty = Math.max(0, this._neutralCount - 3) * 2;
    return clamp(Math.round(base - badPenalty - neutralPenalty), 0, 100);
  },

  reset() {
    this.trust = 25;
    this.understanding = 20;
    this.awareness = 15;
    this._goodCount = 0;
    this._neutralCount = 0;
    this._badCount = 0;
    this.currentIndex = 0;
    this.answers = [];
    this.isAnswered = false;
    this.currentPhase = null;
    // activePersona / scenarios / phases / endings はリセットしない
  },
};

// ─────────────────────────────────────────────────────────────
// ユーティリティ
// ─────────────────────────────────────────────────────────────
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function getEnding(score) {
  for (const ending of GameState.endings) {
    if (score >= ending.minScore) return ending;
  }
  return GameState.endings[GameState.endings.length - 1];
}

function getCurrentPhaseIndex(phaseId) {
  return GameState.phases.findIndex((p) => p.id === phaseId);
}

function _calcGrade(choice) {
  let baseTone = choice.tone;
  if (!baseTone && choice.isGood !== undefined) {
    baseTone = choice.isGood ? "good" : "bad";
  }
  baseTone = baseTone || "neutral";
  const effects = choice.effects || choice.score || {};
  const trustVal = effects.trust || 0;
  if (baseTone === "good") return "excellent";
  if (baseTone === "neutral") return trustVal >= 3 ? "good_enough" : "weak";
  return trustVal >= -3 ? "weak" : "poor";
}

// ─────────────────────────────────────────────────────────────
// DOM 描画
// ─────────────────────────────────────────────────────────────
const Renderer = {
  screens: {
    title:  document.getElementById("screen-title"),
    game:   document.getElementById("screen-game"),
    result: document.getElementById("screen-result"),
    review: document.getElementById("screen-review"),
  },

  showScreen(name) {
    Object.values(this.screens).forEach((el) => el.classList.add("hidden"));
    this.screens[name].classList.remove("hidden");
    window.scrollTo(0, 0);
  },

  // ─── パラメータバー ───────────────────────────────────────
  updateParams() {
    this._setBar("trust",         GameState.trust);
    this._setBar("understanding", GameState.understanding);
    this._setBar("awareness",     GameState.awareness);
  },

  _setBar(key, value) {
    const bar   = document.getElementById(`bar-${key}`);
    const label = document.getElementById(`val-${key}`);
    if (bar)   bar.style.width = `${value}%`;
    if (label) label.textContent = value;
    if (bar) {
      bar.className = "bar-fill";
      if (value >= 70)      bar.classList.add("bar-high");
      else if (value >= 40) bar.classList.add("bar-mid");
      else                  bar.classList.add("bar-low");
    }
  },

  // ─── フェーズ進行バー ─────────────────────────────────────
  updatePhaseBar(currentPhaseId) {
    const phaseIdx = getCurrentPhaseIndex(currentPhaseId);
    GameState.phases.forEach((phase, idx) => {
      const el = document.getElementById(`phase-step-${idx}`);
      if (!el) return;
      el.classList.remove("phase-done", "phase-active", "phase-pending");
      if (idx < phaseIdx)        el.classList.add("phase-done");
      else if (idx === phaseIdx) el.classList.add("phase-active");
      else                       el.classList.add("phase-pending");
    });
    const labelEl = document.getElementById("current-phase-label");
    if (labelEl && GameState.phases[phaseIdx]) {
      labelEl.textContent = `フェーズ${phaseIdx + 1}：${GameState.phases[phaseIdx].label}`;
    }
  },

  // ─── フェーズ切り替え見出し（オーバーレイ） ──────────────
  // フェーズが変わるタイミングで、短い見出しカードをスライドイン表示する。
  showPhaseIntro(phaseId, callback) {
    const phase = GameState.phases.find((p) => p.id === phaseId);
    if (!phase) { callback(); return; }

    const overlay = document.getElementById("phase-intro-overlay");
    const title   = document.getElementById("phase-intro-title");
    const detail  = document.getElementById("phase-intro-detail");
    if (!overlay || !title || !detail) { callback(); return; }

    title.textContent  = phase.intro;
    detail.textContent = phase.introDetail;

    overlay.classList.remove("hidden", "phase-intro-hide");
    overlay.classList.add("phase-intro-show");

    // 2秒後にフェードアウトしてコールバック
    setTimeout(() => {
      overlay.classList.remove("phase-intro-show");
      overlay.classList.add("phase-intro-hide");
      setTimeout(() => {
        overlay.classList.add("hidden");
        callback();
      }, 400);
    }, 2000);
  },

  // ─── 発問ルックアップ（フェーズ×位置） ───────────────────
  _promptTable: {
    current1: [
      { text: "今日は見直しではなく、一緒に確認する場としてご案内しました",         aim: "場をつくる" },
      { text: "ご加入中の保険について、覚えていることをお聞きしました",             aim: "契約の認識" },
      { text: "ご家族やお仕事、日頃の暮らしについてお伺いしました",                 aim: "生活の背景" },
      { text: "暮らしの中で大事にされていることをお聞きしました",                   aim: "大事なこと" },
    ],
    past: [
      { text: "この保険に加入された当時の状況をお伺いしました",                     aim: "当時の状況" },
      { text: "保険を意識されたきっかけをお聞きしました",                           aim: "きっかけ" },
      { text: "この契約に決められた理由をお伺いしました",                           aim: "決め手" },
      { text: "この保険を続けてこられた意味を一緒に振り返っています",               aim: "続けた意味" },
      { text: "当時と今で、お気持ちや状況に変化がないかお伺いしました",             aim: "変化の実感" },
    ],
    current2: [
      { text: "今ご加入中の保障内容を一緒に確認しています",                         aim: "保障の確認" },
      { text: "保障の良い点と、選ばれた判断の意味を整理しています",                 aim: "良さと判断" },
      { text: "ここまでの確認を、今の視点でまとめてお伝えしています",               aim: "整理して返す" },
    ],
    future: [
      { text: "これから先の暮らしで気になることをお伺いしました",                   aim: "今後の暮らし" },
      { text: "具体的に備えておきたいことや、共有したい方についてお聞きしました",   aim: "備えと共有" },
      { text: "今回の確認を踏まえ、次の機会への接点を作っています",                 aim: "次につなぐ" },
    ],
  },

  _getPromptForIndex(question, qIndex) {
    const phase = question.phase || "current1";
    const table = this._promptTable[phase] || this._promptTable.current1;
    let posInPhase = 0;
    for (let i = 0; i < qIndex; i++) {
      if (GameState.scenarios[i]?.phase === phase) posInPhase++;
    }
    return table[Math.min(posInPhase, table.length - 1)];
  },

  _getPrompt(question) {
    return this._getPromptForIndex(question, GameState.currentIndex);
  },

  // ─── 補足説明テキスト（フェーズ×グレード共通） ──────────────
  _supplementTexts: {
    good_enough: {
      current1: "確認の場づくりはできていますが、お客さまの価値観や優先順位にもう少し触れると、後の対話がさらに深まります。聞いた内容を短く整理して返す一手間が信頼形成につながります。",
      past:     "過去の理解はできていますが、お客さまの言葉を要約して返す流れを加えると、「理解されている」実感がさらに強まります。",
      current2: "保障確認はできていますが、当時の判断の意味をもう一歩認め、今の視点で整理して返すと、お客さまが前向きに契約を受け止めやすくなります。",
      future:   "未来への関心は引き出せていますが、提案に寄らず「お客さまが自分で想像し始める余地」をもう少し残すとさらに自然です。見直し不要も立派な結論です。",
    },
    weak: {
      current1: "確認の場であることが伝わらないまま進むと、お客さまが「何のための訪問か」不安になりやすくなります。最初に安心の土台を作ることが信頼形成の起点です。",
      past:     "きっかけと決め手を丁寧に分けて聞かないと、お客さまの価値観や優先順位が見えにくくなり、将来の相談につなげにくくなります。",
      current2: "保障の良さや当時の判断を認める流れが弱いと、お客さまが防御的になりやすく、今の整理も未来の対話も浅くなりがちです。",
      future:   "未来の話が提案寄りだと、確認活動ではなく営業に見えるリスクがあります。結論を急がず、お客さまの気づきを一緒に広げる姿勢が大切です。",
    },
    poor: {
      current1: "確認の場づくりなく先に進むと、対話の土台が不安定になり、信頼形成そのものが難しくなります。",
      past:     "過去を聞かずに進めると、契約の背景も価値観も見えず、表面的な対話で終わりやすくなります。",
      current2: "保障の良さや判断への敬意なく結論に急ぐと、お客さまの過去の選択を否定した印象を与え、主体性が育ちにくくなります。",
      future:   "お客さまの考えより先に提案や結論を出すと、確認活動ではなく営業行為に見えてしまいます。整理して終えること自体が質の高い対応です。",
    },
  },

  _getSupplementText(grade, phase) {
    return (this._supplementTexts[grade] || {})[phase] || "";
  },

  // ─── 段階表示タイマー管理 ────────────────────────────────
  _revealTimers: [],
  _revealPhase: 0,        // 0=発問のみ, 1=返答表示済, 2=選択肢表示済
  _revealCtx: null,       // 現在の段階表示コンテキスト

  _clearRevealTimers() {
    this._revealTimers.forEach(t => clearTimeout(t));
    this._revealTimers = [];
    this._revealPhase = 2;
    this._revealCtx = null;
  },

  /** タップ/クリックで次の段階へスキップ */
  _advanceReveal() {
    const ctx = this._revealCtx;
    if (!ctx || this._revealPhase >= 2) return;

    if (this._revealPhase === 0) {
      // 返答を即表示
      this._revealTimers.forEach(t => clearTimeout(t));
      this._revealTimers = [];
      this._revealPhase = 1;
      [ctx.customerWrap, ctx.speechControls].filter(Boolean).forEach(el => {
        el.classList.remove("question-pending");
        el.classList.add("question-reveal");
      });
      SpeechManager.stop();
      SpeechManager.speak(ctx.customerMessage);

      // 選択肢は0.4秒後に自動表示
      this._revealTimers.push(setTimeout(() => this._showChoices(ctx), 400));

    } else if (this._revealPhase === 1) {
      // 選択肢を即表示
      this._revealTimers.forEach(t => clearTimeout(t));
      this._revealTimers = [];
      this._showChoices(ctx);
    }
  },

  _showChoices(ctx) {
    if (this._revealPhase >= 2) return;
    this._revealPhase = 2;
    [ctx.agentLabel, ctx.choicesEl].filter(Boolean).forEach(el => {
      el.classList.remove("question-pending");
      el.classList.add("question-reveal");
    });
    if (ctx.choicesEl) {
      ctx.choicesEl.querySelectorAll(".choice-btn").forEach(btn => { btn.disabled = false; });
    }
    // スキップ案内を非表示
    const hintEl = document.getElementById("skip-hint");
    if (hintEl) { hintEl.classList.remove("skip-hint-show"); }
  },

  // ─── 問題カード ──────────────────────────────────────────
  renderQuestion(question) {
    // 前の設問のタイマーをクリア
    this._clearRevealTimers();

    // 発問表示
    const prompt = this._getPrompt(question);
    const promptTextEl = document.getElementById("agent-prompt-text");
    const promptAimEl  = document.getElementById("agent-prompt-aim");
    if (promptTextEl) promptTextEl.textContent = prompt.text;
    if (promptAimEl)  promptAimEl.textContent  = prompt.aim;

    // 発問エリアを約2秒間強調表示（視線誘導）
    const promptWrap = document.getElementById("agent-prompt-wrap");
    if (promptWrap) {
      promptWrap.classList.remove("agent-prompt-highlight");
      void promptWrap.offsetWidth;
      promptWrap.classList.add("agent-prompt-highlight");
    }

    // お客さまメッセージをセット（この段階ではまだ非表示）
    const msgEl = document.getElementById("customer-message");
    if (msgEl) msgEl.textContent = question.customerMessage;

    const progressEl = document.getElementById("question-progress");
    if (progressEl) {
      progressEl.textContent = `${GameState.currentIndex + 1} / ${GameState.scenarios.length}`;
    }

    // 選択肢を構築（この段階ではまだ非表示・無効）
    const choicesEl = document.getElementById("choices-area");
    if (!choicesEl) return;
    choicesEl.innerHTML = "";

    question.choices.forEach((choice, idx) => {
      // choice.text がある新形式と、choice.label に本文がある旧形式の両方に対応
      const bodyText = choice.text || choice.label || "";
      const labelLetter = choice.text ? (choice.label || ["A","B","C"][idx]) : ["Ａ","Ｂ","Ｃ"][idx];

      if (!bodyText) console.warn(`[choices] Q${GameState.currentIndex+1} choice[${idx}] に本文がありません`);

      const btn = document.createElement("button");
      btn.className = "choice-btn";
      btn.disabled = true;
      const numSpan = document.createElement("span");
      numSpan.className = "choice-num";
      numSpan.textContent = labelLetter;
      const textSpan = document.createElement("span");
      textSpan.className = "choice-text";
      textSpan.textContent = bodyText;
      btn.appendChild(numSpan);
      btn.appendChild(textSpan);
      btn.addEventListener("click", () => Game.selectChoice(idx));
      choicesEl.appendChild(btn);
    });

    const fbEl = document.getElementById("feedback-area");
    if (fbEl) fbEl.classList.add("hidden");

    const nextBtn = document.getElementById("next-btn");
    if (nextBtn) {
      nextBtn.classList.add("hidden");
      nextBtn.classList.remove("btn-result");
    }

    // ── 段階表示: 発問→返答→選択肢 ──
    const customerWrap = document.querySelector(".customer-bubble-wrap");
    const speechControls = document.getElementById("speech-controls");
    const agentLabel = document.querySelector(".agent-label");

    const pendingEls = [customerWrap, speechControls, agentLabel, choicesEl].filter(Boolean);
    pendingEls.forEach(el => {
      el.classList.remove("question-reveal");
      el.classList.add("question-pending");
    });

    // スキップ案内（初回のみ）
    const hintEl = document.getElementById("skip-hint");
    if (hintEl) {
      if (!sessionStorage.getItem("skip_hint_shown")) {
        hintEl.classList.remove("hidden");
        hintEl.classList.add("skip-hint-show");
        sessionStorage.setItem("skip_hint_shown", "1");
      } else {
        hintEl.classList.add("hidden");
        hintEl.classList.remove("skip-hint-show");
      }
    }

    // 段階表示コンテキストを保持（スキップ用）
    this._revealPhase = 0;
    this._revealCtx = {
      customerWrap, speechControls, agentLabel, choicesEl,
      customerMessage: question.customerMessage,
    };
    const self = this;

    // 約1.8秒後: お客さま返答 + 音声コントロールを表示
    this._revealTimers.push(setTimeout(() => {
      if (self._revealPhase >= 1) return;
      self._revealPhase = 1;
      [customerWrap, speechControls].filter(Boolean).forEach(el => {
        el.classList.remove("question-pending");
        el.classList.add("question-reveal");
      });
      SpeechManager.speak(question.customerMessage);
    }, 1800));

    // 約2.2秒後: 担当者ラベル + 選択肢を表示・有効化
    this._revealTimers.push(setTimeout(() => {
      self._showChoices(self._revealCtx);
    }, 2200));
  },

  // ─── フィードバック表示（4段階評価: ◎○△×） ────────────────
  renderFeedback(question, choiceIdx) {
    const choice = question.choices[choiceIdx];
    const fbEl   = document.getElementById("feedback-area");
    if (!fbEl) return;

    // ── 基本トーン（good / neutral / bad） ──
    let baseTone = choice.tone;
    if (!baseTone && choice.isGood !== undefined) {
      baseTone = choice.isGood ? "good" : "bad";
    }
    baseTone = baseTone || "neutral";

    // ── 4段階評価への変換（trust 値で neutral/bad を細分化） ──
    const effects = choice.effects || choice.score || {};
    const trustVal = effects.trust || 0;
    let grade;
    if (baseTone === "good") {
      grade = "excellent";
    } else if (baseTone === "neutral") {
      grade = trustVal >= 3 ? "good_enough" : "weak";
    } else {
      grade = trustVal >= -3 ? "weak" : "poor";
    }

    const gradeMap = {
      excellent:   { symbol: "◎", label: "とても良い対応です",     cls: "feedback-excellent"   },
      good_enough: { symbol: "○", label: "良い対応です",           cls: "feedback-good-enough" },
      weak:        { symbol: "△", label: "方向性はあるが弱い対応", cls: "feedback-weak"        },
      poor:        { symbol: "×", label: "明らかに違う対応",       cls: "feedback-poor"        },
    };
    const g = gradeMap[grade];
    const effectText = this._formatEffects(effects);

    // ── 補足説明（◎以外：フェーズに応じた学習ヒント） ──
    let supplementHtml = "";
    if (grade !== "excellent") {
      const supText = this._getSupplementText(grade, question.phase || "current1");
      if (supText) {
        supplementHtml = `
          <div class="feedback-supplement">
            <span class="supplement-icon">📝</span>
            <p class="supplement-text">${supText}</p>
          </div>`;
      }
    }

    fbEl.className = `feedback-area ${g.cls}`;
    fbEl.innerHTML = `
      <div class="feedback-header">
        <span class="feedback-grade-symbol">${g.symbol}</span>
        <span class="feedback-grade-label">${g.label}</span>
        <span class="feedback-effect">${effectText}</span>
      </div>
      <p class="feedback-text">${choice.feedback || ""}</p>
      ${supplementHtml}
      <div class="learning-point">
        <span class="learning-point-icon">💡</span>
        <p class="learning-point-text">${question.learningPoint || ""}</p>
      </div>
    `;
    fbEl.classList.remove("hidden");

    // 選択肢ボタンの状態更新（4段階グレードで色分け）
    const btns = document.querySelectorAll(".choice-btn");
    btns.forEach((btn, idx) => {
      btn.disabled = true;
      if (idx === choiceIdx) {
        btn.classList.add(`choice-selected-${grade}`);
      } else {
        btn.classList.add("choice-dimmed");
      }
    });

    const nextBtn = document.getElementById("next-btn");
    if (nextBtn) {
      nextBtn.classList.remove("hidden");
      const isLast = GameState.currentIndex >= GameState.scenarios.length - 1;
      nextBtn.textContent = isLast ? "結果を見る" : "次へ";
      nextBtn.classList.toggle("btn-result", isLast);
    }

    // フィードバック表示後にボタンまでスクロール（特にスマホで見切れ防止）
    setTimeout(() => {
      fbEl.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 100);
    setTimeout(() => {
      if (nextBtn) nextBtn.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 500);
  },

  _formatEffects(effects) {
    const fmt = (v) => (v >= 0 ? `+${v}` : `${v}`);
    const parts = [];
    if (effects.trust         !== undefined) parts.push(`信頼 ${fmt(effects.trust)}`);
    if (effects.understanding !== undefined) parts.push(`理解 ${fmt(effects.understanding)}`);
    if (effects.awareness     !== undefined) parts.push(`把握 ${fmt(effects.awareness)}`);
    return parts.join(" / ");
  },

  // ─── 結果画面 ────────────────────────────────────────────
  renderResult() {
    const score  = GameState.finalScore();
    const ending = getEnding(score);

    // プレイ済み+ベストランク記録
    const playedKey = GameState.activePersona
      ? Object.keys(PERSONAS).find(k => PERSONAS[k] === GameState.activePersona)
      : null;
    if (playedKey) {
      ProgressStore.record(playedKey, ending.rank, score);
      _refreshPlayedMarks();
      _refreshProgressSummary();
    }

    const rankEl = document.getElementById("result-rank");
    if (rankEl) {
      rankEl.textContent = ending.rank;
      rankEl.className   = `result-rank rank-${ending.rank.toLowerCase()}`;
    }

    this._setText("result-title",       ending.title);
    this._setText("result-description", ending.description);
    this._setText("result-score",       `${score} / 100`);
    this._setText("result-trust",         `信頼度：${GameState.trust}`);
    this._setText("result-understanding", `理解度：${GameState.understanding}`);
    this._setText("result-awareness",     `把握度：${GameState.awareness}`);

    // バーはDOMが表示されてからwidthをセットするとアニメが効く
    setTimeout(() => {
      this._setResultBar("result-bar-trust",         GameState.trust);
      this._setResultBar("result-bar-understanding", GameState.understanding);
      this._setResultBar("result-bar-awareness",     GameState.awareness);
    }, 50);

    const goodEl = document.getElementById("result-good-points");
    if (goodEl) {
      goodEl.innerHTML = ending.goodPoints.length
        ? ending.goodPoints.map((p) => `<li>${p}</li>`).join("")
        : "<li>次回はさらに良い対応を目指しましょう</li>";
    }

    const impEl = document.getElementById("result-improvements");
    if (impEl) {
      impEl.innerHTML = ending.improvements.map((p) => `<li>${p}</li>`).join("");
    }

    this._setText("result-field-tip", ending.fieldTip);

    // フェーズ別振り返り
    this._renderPhaseReview();

    // 次ケース提案（弱フェーズ情報を渡す）
    this._renderNextCases();
  },

  // ── フェーズ別振り返り ──────────────────────────────────────
  _analyzePhases() {
    const phases = {
      current1: { good: 0, neutral: 0, bad: 0, total: 0, label: "現在（現状の確認）" },
      past:     { good: 0, neutral: 0, bad: 0, total: 0, label: "過去（事情の確認）" },
      current2: { good: 0, neutral: 0, bad: 0, total: 0, label: "現在（変化・保障確認）" },
      future:   { good: 0, neutral: 0, bad: 0, total: 0, label: "未来（潜在ニーズ）" },
    };
    // きっかけ(Q6=index5) / 決め手(Q7=index6) のサブ分析
    const sub = {
      trigger:  { tone: null, label: "きっかけ確認" },   // Q6
      decision: { tone: null, label: "決め手確認" },      // Q7
    };
    GameState.answers.forEach(a => {
      const p = phases[a.phase];
      if (!p) return;
      p.total++;
      if (a.tone === "good") p.good++;
      else if (a.tone === "bad") p.bad++;
      else p.neutral++;
      // Q6 / Q7 を特定（id ベースまたは index ベース）
      if (a.qIndex === 5 || a.questionId === 6)  sub.trigger.tone  = a.tone;
      if (a.qIndex === 6 || a.questionId === 7)  sub.decision.tone = a.tone;
    });
    return { phases, sub };
  },

  _phaseStrength(s) {
    if (s.total === 0) return "none";
    const r = s.good / s.total;
    if (r >= 0.75) return "strong";
    if (r >= 0.5 || s.bad === 0) return "moderate";
    return "weak";
  },

  _renderPhaseReview() {
    const el = document.getElementById("result-phase-review");
    if (!el) return;
    const { phases, sub } = this._analyzePhases();
    // 弱フェーズ情報を後で次ケース提案に使うため保持
    this._lastPhaseAnalysis = phases;
    this._lastSubAnalysis   = sub;

    const fb = {
      current1: {
        strong:   "確認の場としての安心感を作り、生活状況や価値観にも触れて後の対話への信頼の土台を築けています。",
        moderate: "確認の場づくりはおおむね良好。お客さまの価値観や優先順位にもう少し触れると、信頼形成がさらに深まります。",
        weak:     "確認の場であることが十分に伝わらず、対話の土台が弱くなりました。「見直しではなく確認の場」という安心を最初に作ることがポイントです。",
      },
      current2: {
        strong:   "保障内容の良さを確認し、当時の判断の意味も自然に認めたうえで今の視点から整理できています。お客さまの言葉を受け止めて返す流れが信頼を深めています。",
        moderate: "保障確認はできていますが、当時の判断の意味をもう一歩認め、聞いた内容を整理して返す一手間を加えると、お客さまが契約をさらに前向きに受け止めやすくなります。",
        weak:     "保障の良さや当時の判断を認める流れが弱く、契約の意味が整理しきれないまま進んだ印象です。内容の確認→良さの発見→判断を認める→整理して返す、の流れを意識しましょう。",
      },
      future: {
        strong:   "提案に急がず、お客さまが自分で将来を想像し始める流れを自然に作れています。見直し不要という結論も含めて、質の高い確認活動です。",
        moderate: "未来への関心は引き出せていますが、提案に寄らず「一緒に想像する」余地をもう少し残すとさらに自然です。",
        weak:     "未来の話が提案寄りになりました。結論を急がず整理して終えること自体が、次回の相談しやすさにつながります。",
      },
    };
    // 過去フェーズは全体 + きっかけ/決め手のサブ表示
    const pastFb = {
      strong:   "きっかけ・決め手を丁寧に分けて聞けており、契約の意味が立体的に見えています。",
      moderate: "過去の確認はできていますが、きっかけと決め手の整理をもう一歩意識するとさらに自然です。",
      weak:     "きっかけと決め手の整理がやや弱め。過去を丁寧に聞くことで現在の契約の意味が見えやすくなります。",
    };
    // きっかけ/決め手のサブフィードバック
    const subFb = {
      trigger: {
        good:    "保険を意識した入口（出来事・不安・背景）を自然に引き出せています。",
        neutral: "きっかけは聞けていますが、お客さまがなぜ保険を意識したのか、もう一段背景に触れると入口が明確になります。",
        bad:     "きっかけの確認が不十分でした。「何があって保険を意識したか」を先に聞くことで、決め手の話に深みが出ます。",
      },
      decision: {
        good:    "なぜその契約を選んだか（信頼・比較軸・納得材料）を丁寧に確認できています。",
        neutral: "決め手は聞けていますが、「何に納得してその契約を選んだか」をもう少し深めると、今の保障の意味が見えやすくなります。",
        bad:     "決め手の確認が弱めでした。「なぜその契約だったのか」を知ることで、お客さまにとっての保障の価値が立体的に見えてきます。",
      },
    };

    let html = '<h3 class="result-section-title">フェーズ別の振り返り</h3>';

    // current1
    const c1 = phases.current1;
    const c1str = this._phaseStrength(c1);
    if (c1str !== "none") {
      html += this._phaseItemHtml(c1, c1str, fb.current1[c1str]);
    }

    // past（全体 + きっかけ/決め手サブ表示）
    const pastStats = phases.past;
    const pastStr = this._phaseStrength(pastStats);
    if (pastStr !== "none") {
      let pastDetail = pastFb[pastStr];
      // きっかけ/決め手のサブ行
      let subHtml = "";
      if (sub.trigger.tone) {
        const t = sub.trigger.tone === "good" ? "good" : sub.trigger.tone === "bad" ? "bad" : "neutral";
        const tIcon = t === "good" ? "◎" : t === "neutral" ? "○" : "△";
        subHtml += `<div class="sub-review"><span class="sub-review-icon">${tIcon}</span><span class="sub-review-label">きっかけ確認</span><span class="sub-review-text">${subFb.trigger[t]}</span></div>`;
      }
      if (sub.decision.tone) {
        const d = sub.decision.tone === "good" ? "good" : sub.decision.tone === "bad" ? "bad" : "neutral";
        const dIcon = d === "good" ? "◎" : d === "neutral" ? "○" : "△";
        subHtml += `<div class="sub-review"><span class="sub-review-icon">${dIcon}</span><span class="sub-review-label">決め手確認</span><span class="sub-review-text">${subFb.decision[d]}</span></div>`;
      }
      html += `
        <div class="phase-review-item phase-review-${pastStr}">
          <div class="phase-review-header">
            <span class="phase-review-icon">${pastStr === "strong" ? "○" : pastStr === "moderate" ? "–" : "△"}</span>
            <span class="phase-review-label">${pastStats.label}</span>
            <span class="phase-review-score">${pastStats.good}/${pastStats.total} ◎</span>
          </div>
          <p class="phase-review-text">${pastDetail}</p>
          ${subHtml ? `<div class="sub-review-wrap">${subHtml}<p class="sub-review-why">きっかけ（入口）と決め手（納得材料）を分けて把握することで、将来どんな順序や言葉ならお客さまが自然に考えやすいかが見えてきます。</p></div>` : ""}
        </div>`;
    }

    // current2, future
    for (const id of ["current2", "future"]) {
      const stats = phases[id];
      const str = this._phaseStrength(stats);
      if (str === "none") continue;
      html += this._phaseItemHtml(stats, str, fb[id][str]);
    }

    el.innerHTML = html;
  },

  /** フェーズ振り返り1行分のHTML */
  _phaseItemHtml(stats, strength, text) {
    const icon = strength === "strong" ? "○" : strength === "moderate" ? "–" : "△";
    return `
      <div class="phase-review-item phase-review-${strength}">
        <div class="phase-review-header">
          <span class="phase-review-icon">${icon}</span>
          <span class="phase-review-label">${stats.label}</span>
          <span class="phase-review-score">${stats.good}/${stats.total} ◎</span>
        </div>
        <p class="phase-review-text">${text}</p>
      </div>`;
  },

  _renderNextCases() {
    const el = document.getElementById("result-next-cases");
    if (!el || typeof PERSONA_META === "undefined") { return; }

    // 現在のペルソナのキーを取得
    const currentKey = GameState.activePersona
      ? Object.keys(PERSONAS).find(
          k => PERSONAS[k] === GameState.activePersona
        )
      : null;
    const currentMeta = currentKey && PERSONA_META[currentKey];
    if (!currentMeta || !currentMeta.nextKeys) { el.innerHTML = ""; return; }

    const reasons = currentMeta.nextReasons || {};
    const cards = currentMeta.nextKeys
      .filter(k => PERSONA_META[k])
      .map(k => {
        const m = PERSONA_META[k];
        const reason = reasons[k] || "";
        return `<button class="rnc-card" data-persona="${k}">
          <span class="rnc-name">${m.name}</span>
          <span class="rnc-attr">${m.ageBand}・${m.difficulty}</span>
          <span class="rnc-theme">${m.shortTheme}</span>
          ${reason ? `<span class="rnc-reason">${reason}</span>` : ""}
        </button>`;
      }).join("");

    if (!cards) { el.innerHTML = ""; return; }

    // 弱フェーズ + きっかけ/決め手に基づくヒント
    let weakHint = "";
    if (this._lastPhaseAnalysis) {
      const hints = [];
      const weakNames = Object.entries(this._lastPhaseAnalysis)
        .filter(([_, s]) => this._phaseStrength(s) === "weak")
        .map(([_, s]) => s.label);
      if (weakNames.length > 0) {
        hints.push(`${weakNames.join("・")}の練習を意識してみましょう`);
      }
      // きっかけ/決め手の具体ヒント
      if (this._lastSubAnalysis) {
        if (this._lastSubAnalysis.trigger.tone && this._lastSubAnalysis.trigger.tone !== "good") {
          hints.push("「なぜ保険を意識したか」を聞く練習に注目");
        }
        if (this._lastSubAnalysis.decision.tone && this._lastSubAnalysis.decision.tone !== "good") {
          hints.push("「なぜその契約を選んだか」を深める練習に注目");
        }
      }
      if (hints.length > 0) {
        weakHint = `<p class="rnc-weak-hint">${hints.join("。")}。</p>`;
      }
    }

    el.innerHTML = `
      <h3 class="rnc-title">次におすすめのケース</h3>
      ${weakHint}
      <div class="rnc-list">${cards}</div>`;

    // カードクリックでそのペルソナを選択して開始
    el.querySelectorAll(".rnc-card").forEach(card => {
      card.addEventListener("click", () => {
        const key = card.dataset.persona;
        const persona = PERSONAS[key];
        if (!persona) return;
        GameState.setPersona(persona);
        SpeechManager.applyPersonaVoice(key);
        Game.start();
      });
    });
  },

  // ─── 復習画面 ───────────────────────────────────────────
  renderReview(showAll) {
    const listEl = document.getElementById("review-list");
    const countEl = document.getElementById("review-count");
    if (!listEl) return;

    const gradeMap = {
      excellent:   { symbol: "◎", label: "とても良い対応", cls: "review-grade-excellent" },
      good_enough: { symbol: "○", label: "良い対応",       cls: "review-grade-good-enough" },
      weak:        { symbol: "△", label: "弱い対応",       cls: "review-grade-weak" },
      poor:        { symbol: "×", label: "違う対応",       cls: "review-grade-poor" },
    };

    const phaseLabels = {
      current1: "現在",
      past:     "過去",
      current2: "現在（保障確認）",
      future:   "未来",
    };

    const name = GameState.activePersona?.name || "お客さま";
    const items = [];
    let nonExcellentCount = 0;

    GameState.answers.forEach((answer) => {
      const question = GameState.scenarios[answer.qIndex];
      if (!question) return;
      const choice = question.choices[answer.choiceIndex];
      if (!choice) return;
      const grade = _calcGrade(choice);
      const isExcellent = grade === "excellent";
      if (!isExcellent) nonExcellentCount++;
      if (!showAll && isExcellent) return;

      const prompt = this._getPromptForIndex(question, answer.qIndex);
      const g = gradeMap[grade];
      const supText = !isExcellent ? this._getSupplementText(grade, question.phase || "current1") : "";
      const choiceText = choice.text || choice.label || "";

      items.push(`
        <div class="review-card ${g.cls}">
          <div class="review-card-header">
            <span class="review-q-num">Q${answer.qIndex + 1}</span>
            <span class="review-phase-tag">${phaseLabels[question.phase] || ""}</span>
            <span class="review-grade-badge ${g.cls}">${g.symbol} ${g.label}</span>
          </div>
          <div class="review-section review-prompt">
            <div class="review-section-label">発問</div>
            <p class="review-prompt-text">${prompt.text}</p>
            <span class="review-prompt-aim">${prompt.aim}</span>
          </div>
          <div class="review-section review-customer">
            <div class="review-section-label">返答</div>
            <p class="review-customer-text">${question.customerMessage}</p>
          </div>
          <div class="review-section review-choice">
            <div class="review-section-label">選択</div>
            <p class="review-choice-text">${choiceText}</p>
          </div>
          <div class="review-section review-feedback">
            <p class="review-feedback-text">${choice.feedback || ""}</p>
            ${supText ? `<div class="review-supplement"><span class="supplement-icon">📝</span><p class="supplement-text">${supText}</p></div>` : ""}
          </div>
        </div>`);
    });

    if (countEl) {
      countEl.textContent = showAll
        ? `全${GameState.answers.length}問`
        : `${nonExcellentCount}問（◎以外）`;
    }

    if (items.length === 0) {
      listEl.innerHTML = `
        <div class="review-empty">
          <p class="review-empty-text">すべて◎の対応でした</p>
          <p class="review-empty-sub">全問で適切な対応ができています。この調子で他のケースにも挑戦してみましょう。</p>
        </div>`;
    } else {
      listEl.innerHTML = items.join("");
    }
  },

  _setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  },

  _setResultBar(id, value) {
    const el = document.getElementById(id);
    if (el) el.style.width = `${value}%`;
  },
};

// ─────────────────────────────────────────────────────────────
// ゲーム進行制御
// ─────────────────────────────────────────────────────────────
const Game = {
  start() {
    GameState.reset();
    Renderer.showScreen("game");
    // 最初のフェーズ見出しを表示してから問題を開始
    const firstPhase = GameState.scenarios[0]?.phase;
    Renderer.showPhaseIntro(firstPhase, () => {
      GameState.currentPhase = firstPhase;
      this._loadQuestion();
    });
  },

  _loadQuestion() {
    const question = GameState.scenarios[GameState.currentIndex];
    if (!question) return;
    GameState.isAnswered = false;
    Renderer.updateParams();
    Renderer.updatePhaseBar(question.phase);
    Renderer.renderQuestion(question);
  },

  selectChoice(choiceIdx) {
    if (GameState.isAnswered) return;
    GameState.isAnswered = true;

    const question = GameState.scenarios[GameState.currentIndex];
    const choice   = question.choices[choiceIdx];

    // 旧形式(effects) と 新形式(score) の両方に対応
    const effects = choice.effects || choice.score || {};
    GameState.addEffect(effects);

    // 選択品質を記録
    let tone = choice.tone;
    if (!tone && choice.isGood !== undefined) {
      tone = choice.isGood ? "good" : "bad";
    }
    if (tone === "good") GameState._goodCount++;
    else if (tone === "bad") GameState._badCount++;
    else GameState._neutralCount++;

    GameState.answers.push({
      questionId:  question.id,
      choiceIndex: choiceIdx,
      effects:     effects,
      phase:       question.phase || "current1",
      tone:        tone || "neutral",
      qIndex:      GameState.currentIndex,   // 0始まり通し番号（Q6=index5, Q7=index6）
    });

    Renderer.updateParams();
    Renderer.renderFeedback(question, choiceIdx);
  },

  next() {
    // 次へ進む前に読み上げを停止し、段階表示タイマーをクリア
    SpeechManager.stop();
    Renderer._clearRevealTimers();
    GameState.currentIndex++;

    if (GameState.currentIndex >= GameState.scenarios.length) {
      Renderer.renderResult();
      Renderer.showScreen("result");
      return;
    }

    const nextQuestion = GameState.scenarios[GameState.currentIndex];
    const nextPhase    = nextQuestion?.phase;

    // フェーズが変わったらオーバーレイを表示
    if (nextPhase && nextPhase !== GameState.currentPhase) {
      GameState.currentPhase = nextPhase;
      Renderer.updatePhaseBar(nextPhase);
      Renderer.showPhaseIntro(nextPhase, () => {
        this._loadQuestion();
      });
    } else {
      this._loadQuestion();
    }
  },

  goTitle() {
    Renderer.showScreen("title");
  },

  retry() {
    this.start();
  },
};

// ─────────────────────────────────────────────────────────────
// 進捗管理（ファイルスコープ — Renderer.renderResult から参照するため）
// ─────────────────────────────────────────────────────────────
const _storage = localStorage;
const PROGRESS_KEY = "persona_progress";

const ProgressStore = {
  _load() {
    try { return JSON.parse(_storage.getItem(PROGRESS_KEY)) || {}; } catch { return {}; }
  },
  _save(data) {
    _storage.setItem(PROGRESS_KEY, JSON.stringify(data));
  },
  isPlayed(key) {
    return !!this._load()[key];
  },
  getAll() {
    return this._load();
  },
  record(key, rank, score) {
    const data = this._load();
    const prev = data[key];
    if (!prev || score > prev.score) {
      data[key] = { rank, score };
    }
    this._save(data);
  },
  playedCount() {
    return Object.keys(this._load()).length;
  },
  /** 個別ケースの進捗を削除 */
  deleteOne(key) {
    const data = this._load();
    if (!(key in data)) return;
    delete data[key];
    this._save(data);
  },
  /** 全進捗を削除 */
  reset() {
    _storage.removeItem(PROGRESS_KEY);
  },
};

function _refreshPlayedMarks() {
  // フィルター式UIでは詳細パネル内にプレイ済み表示するため no-op
}

function _refreshProgressSummary() {
  const el = document.getElementById("progress-summary");
  if (!el) return;
  const total = Object.keys(PERSONAS).length;
  const done  = ProgressStore.playedCount();
  if (done === 0) {
    el.textContent = "";
    return;
  }
  el.textContent = done >= total
    ? `${total}/${total} 完了`
    : `${done}/${total} 完了`;
}

// ─────────────────────────────────────────────────────────────
// 初期化
// ─────────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {

  // 進捗リセット
  function _resetProgress() {
    if (!confirm("進捗をリセットしますか？\n\n完了済み表示・ベストランク・スコアがすべて消えます。\nこの操作は元に戻せません。")) return;
    ProgressStore.reset();
    _refreshProgressSummary();
    // 詳細パネルを再描画（プレイ済み表示を消す）
    const currentKey = _buildPersonaKey(_filterGender, _filterAge, _filterDiff);
    _currentDetailKey = null;
    _updateDetail(currentKey);
  }

  // ─── ペルソナ選択UI（性別×年代×難易度フィルター） ─────────────
  const hasMeta = typeof PERSONA_META !== "undefined";

  // フィルター状態
  let _filterGender = "male";
  let _filterAge    = "50代";
  let _filterDiff   = "初級";

  function _buildPersonaKey(gender, ageBand, difficulty) {
    const g = gender === "male" ? "m" : "f";
    const a = ageBand.replace("代", "");
    const d = difficulty === "初級" ? "beginner" : difficulty === "中級" ? "intermediate" : "advanced";
    return `${g}${a}_${d}`;
  }

  function _diffCssClass(d) {
    return d === "初級" ? "beginner" : d === "中級" ? "intermediate" : "advanced";
  }

  // 詳細パネル
  const detailEl = document.getElementById("persona-detail");
  let _currentDetailKey = null;

  function _updateDetail(key) {
    if (!detailEl || !hasMeta) return;
    if (key === _currentDetailKey) return;
    _currentDetailKey = key;
    const meta = PERSONA_META[key];
    if (!meta) { _showEmptyDetail(); return; }

    const _tagClass = (f) => {
      if (f === "傾聴" || f === "尊重") return "pd-tag-listen";
      if (f === "整理") return "pd-tag-organize";
      if (f === "入門") return "pd-tag-intro";
      if (f === "高難度") return "pd-tag-advanced";
      return "";
    };
    const focusTags = (meta.focus || []).map(f => `<span class="pd-tag ${_tagClass(f)}">${f}</span>`).join("");
    const rec = ProgressStore.getAll()[key];

    const newHtml = `
      <div class="pd-card pd-fade-in">
        <div class="pd-header">
          <span class="pd-name">${meta.name}</span>
          ${rec ? `<span class="pd-played">最高 ${rec.rank}（${rec.score}点）</span><button class="pd-reset-one" data-key="${key}" title="このケースの進捗をリセット">リセット</button>` : ""}
        </div>
        <div class="pd-sub-header">
          <span class="pd-attr">${meta.ageBand}${meta.gender === "male" ? "男性" : "女性"}</span>
          <span class="pd-difficulty pd-diff-${_diffCssClass(meta.difficulty)}">${meta.difficulty}</span>
          ${focusTags ? `<span class="pd-tags">${focusTags}</span>` : ""}
        </div>
        <p class="pd-profile">${meta.profile || ""}</p>
        <div class="pd-section">
          <span class="pd-label">テーマ</span>
          <p class="pd-value">${meta.theme}</p>
        </div>
        <div class="pd-section">
          <span class="pd-label">学べること</span>
          <p class="pd-value">${meta.learnable || ""}</p>
        </div>
        ${meta.outcome ? `<div class="pd-section">
          <span class="pd-label">身につくこと</span>
          <p class="pd-value pd-outcome">${meta.outcome}</p>
        </div>` : ""}
        ${meta.recommendedFor ? `<div class="pd-section pd-recommend">
          <span class="pd-label">おすすめ</span>
          <p class="pd-value">${meta.recommendedFor}</p>
        </div>` : ""}
        <div class="pd-phase-hint">
          <span class="pd-phase-hint-title">学習のポイント</span>
          <span class="pd-phase-hint-item"><b>きっかけ</b> — 保険を意識した入口</span>
          <span class="pd-phase-hint-item"><b>決め手</b> — 契約を選んだ納得材料</span>
          <span class="pd-phase-hint-note">この2つを分けて聞くことが、対話の質を高めます</span>
        </div>
      </div>`;

    const existing = detailEl.querySelector(".pd-card");
    if (existing) {
      existing.classList.add("pd-fade-out");
      existing.addEventListener("animationend", () => { detailEl.innerHTML = newHtml; }, { once: true });
    } else {
      detailEl.innerHTML = newHtml;
    }
  }

  function _showEmptyDetail() {
    if (!detailEl) return;
    _currentDetailKey = null;
    detailEl.innerHTML = `
      <div class="pd-card pd-empty pd-fade-in">
        <p class="pd-empty-text">このケースは準備中です</p>
      </div>`;
  }

  // 個別リセット（イベント委譲）
  if (detailEl) {
    detailEl.addEventListener("click", (e) => {
      const btn = e.target.closest(".pd-reset-one");
      if (!btn) return;
      const key = btn.dataset.key;
      const name = (hasMeta && PERSONA_META[key]) ? PERSONA_META[key].name : "このケース";
      if (!confirm(`${name}の進捗をリセットしますか？\nベストランク・スコアが消えます。`)) return;
      ProgressStore.deleteOne(key);
      _refreshProgressSummary();
      _currentDetailKey = null;
      _updateDetail(key);
    });
  }

  // フィルター変更時の共通処理
  function _onFilterChange() {
    const key = _buildPersonaKey(_filterGender, _filterAge, _filterDiff);
    if (PERSONAS[key]) {
      GameState.setPersona(PERSONAS[key]);
      SpeechManager.applyPersonaVoice(key);
      _rebuildPhaseBar();
      _currentDetailKey = null;
      _updateDetail(key);
    } else {
      _showEmptyDetail();
    }
  }

  // フィルターUI生成
  const filtersEl = document.getElementById("persona-filters");
  if (filtersEl) {
    const AGE_BANDS = ["20代", "30代", "40代", "50代", "60代", "70代", "80代"];
    filtersEl.innerHTML = `
      <div class="filter-row">
        <span class="filter-label">性別</span>
        <div class="filter-buttons" id="filter-gender">
          <button class="filter-btn filter-active" data-value="male">男性</button>
          <button class="filter-btn" data-value="female">女性</button>
        </div>
      </div>
      <div class="filter-row">
        <span class="filter-label">年代</span>
        <div class="filter-buttons" id="filter-age">
          ${AGE_BANDS.map(a => `<button class="filter-btn${a === "50代" ? " filter-active" : ""}" data-value="${a}">${a}</button>`).join("")}
        </div>
      </div>
      <div class="filter-row">
        <span class="filter-label">難易度</span>
        <div class="filter-buttons" id="filter-difficulty">
          <button class="filter-btn filter-active" data-value="初級">初級</button>
          <button class="filter-btn" data-value="中級">中級</button>
          <button class="filter-btn" data-value="上級">上級</button>
        </div>
      </div>`;

    function _setupFilterRow(containerId, setter) {
      const el = document.getElementById(containerId);
      if (!el) return;
      el.addEventListener("click", (e) => {
        const btn = e.target.closest(".filter-btn");
        if (!btn) return;
        el.querySelectorAll(".filter-btn").forEach(b => b.classList.remove("filter-active"));
        btn.classList.add("filter-active");
        setter(btn.dataset.value);
        _onFilterChange();
      });
    }
    _setupFilterRow("filter-gender",     v => { _filterGender = v; });
    _setupFilterRow("filter-age",        v => { _filterAge = v; });
    _setupFilterRow("filter-difficulty",  v => { _filterDiff = v; });
  }

  _refreshProgressSummary();

  // ─── ランダム選出（全ケースから抽選） ──────────────────────
  let _lastRandomKey = null;

  /** フィルターUIのactive状態を指定値に合わせる */
  function _syncFilterUI(containerId, value, stateSetter) {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.querySelectorAll(".filter-btn").forEach(b => {
      b.classList.toggle("filter-active", b.dataset.value === value);
    });
    stateSetter(value);
  }

  function _randomSelect() {
    if (!hasMeta) return;
    let candidates = Object.keys(PERSONA_META).filter(key => !!PERSONAS[key]);
    if (candidates.length === 0) return;
    if (_lastRandomKey && candidates.length > 1) {
      candidates = candidates.filter(k => k !== _lastRandomKey);
    }
    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    _lastRandomKey = picked;
    const meta = PERSONA_META[picked];

    // 選択状態を更新（フィルターUIはそのまま維持）
    GameState.setPersona(PERSONAS[picked]);
    SpeechManager.applyPersonaVoice(picked);
    _rebuildPhaseBar();
    _currentDetailKey = null;
    _updateDetail(picked);

    // 詳細パネルに軽いハイライト + 必要時のみスクロール補正
    setTimeout(() => {
      const card = detailEl?.querySelector(".pd-card");
      if (!card) return;
      card.classList.add("pd-highlight");
      setTimeout(() => card.classList.remove("pd-highlight"), 600);
      // カードが画面内に十分見えていなければスクロール
      const rect = card.getBoundingClientRect();
      const vh = window.innerHeight;
      if (rect.top < 0 || rect.bottom > vh) {
        card.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 300);

    // 一時メッセージ表示
    _showRandomToast(meta.name);
  }

  let _toastTimer = null;
  function _showRandomToast(name) {
    const el = document.getElementById("random-toast");
    if (!el) return;
    if (_toastTimer) { clearTimeout(_toastTimer); _toastTimer = null; }
    el.classList.remove("random-toast-show", "random-toast-hide");
    el.textContent = `${name}を選びました`;
    void el.offsetWidth;
    el.classList.add("random-toast-show");
    _toastTimer = setTimeout(() => {
      el.classList.remove("random-toast-show");
      el.classList.add("random-toast-hide");
      _toastTimer = null;
    }, 2000);
  }

  document.getElementById("random-select-btn")?.addEventListener("click", _randomSelect);

  // ─── デフォルトペルソナをセット（m50_beginner = 高橋さん） ────
  const _defaultKey = "m50_beginner";
  if (PERSONAS[_defaultKey]) {
    GameState.setPersona(PERSONAS[_defaultKey]);
    SpeechManager.applyPersonaVoice(_defaultKey);
  }
  _updateDetail(_defaultKey);

  // ─── フェーズバー生成（ペルソナ選択後に呼び出す） ────────────
  function _rebuildPhaseBar() {
    const phaseBar = document.getElementById("phase-bar");
    if (phaseBar) {
      phaseBar.innerHTML = GameState.phases.map((phase, idx) => `
        <div class="phase-step" id="phase-step-${idx}" title="${phase.description}">
          <div class="phase-dot"></div>
          <div class="phase-label">${phase.label}</div>
        </div>
      `).join('<div class="phase-connector"></div>');
    }
  }
  _rebuildPhaseBar();

  document.getElementById("start-btn")    ?.addEventListener("click", () => {
    // 音声アンロック: ユーザー操作内で空utteranceを発行してブラウザ制限を解除
    if (StandardEngine.supported) {
      const unlock = new SpeechSynthesisUtterance("");
      unlock.volume = 0;
      speechSynthesis.speak(unlock);
      speechSynthesis.cancel();
    }
    Game.start();
  });
  document.getElementById("next-btn")     ?.addEventListener("click", () => Game.next());
  document.getElementById("retry-btn")    ?.addEventListener("click", () => Game.retry());
  document.getElementById("title-btn")    ?.addEventListener("click", () => {
    Game.goTitle();
    _rebuildPhaseBar();
    _refreshProgressSummary();
    // 現在のフィルター状態に合わせて詳細パネルを再描画
    const currentKey = _buildPersonaKey(_filterGender, _filterAge, _filterDiff);
    _currentDetailKey = null;
    _updateDetail(currentKey);
  });
  // 復習ボタン
  document.getElementById("review-btn")?.addEventListener("click", () => {
    const checkbox = document.getElementById("review-show-all");
    if (checkbox) checkbox.checked = false;
    Renderer.renderReview(false);
    Renderer.showScreen("review");
  });
  document.getElementById("review-back-btn")?.addEventListener("click", () => {
    Renderer.showScreen("result");
  });
  document.getElementById("review-back-btn-bottom")?.addEventListener("click", () => {
    Renderer.showScreen("result");
  });
  document.getElementById("review-show-all")?.addEventListener("change", (e) => {
    Renderer.renderReview(e.target.checked);
  });

  // ゲーム画面タップで段階表示をスキップ
  // 選択肢ボタン・音声コントロール・次へボタンのクリックは除外
  document.querySelector(".game-main")?.addEventListener("click", (e) => {
    if (e.target.closest(".choice-btn, .speech-controls, #next-btn, .feedback-area")) return;
    Renderer._advanceReveal();
  });

  // 音声UIのイベントは SpeechManager.init() → _buildModeUI() 内で接続済み

  // 音声機能の初期化
  SpeechManager.init().catch(e => console.warn("[Speech] init error:", e));

  // リセットボタン
  document.getElementById("progress-reset-btn")?.addEventListener("click", _resetProgress);

  Renderer.showScreen("title");
});
