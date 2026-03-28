/* =========================================================================
   TECHTOTS ARCADE - CORE LOGIC
   ========================================================================= */

// --- 1. Audio System (Synthetic WebAudio) ---
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
const AudioSys = {
    enabled: true,
    playTone(freq, type = 'sine', duration = 0.1, vol = 0.5) {
        if (!this.enabled || audioCtx.state === 'suspended') return;
        
        const osc = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();
        
        osc.type = type;
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
        
        gainNode.gain.setValueAtTime(vol, audioCtx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + duration);
        
        osc.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        
        osc.start();
        osc.stop(audioCtx.currentTime + duration);
    },
    click() { this.playTone(600, 'sine', 0.05, 0.3); },
    pop() { this.playTone(800, 'triangle', 0.1, 0.3); },
    success() { 
        this.playTone(400, 'square', 0.1, 0.2); 
        setTimeout(() => this.playTone(600, 'square', 0.2, 0.2), 100);
    },
    fail() { this.playTone(150, 'sawtooth', 0.3, 0.3); },
    win() {
        [523.25, 659.25, 783.99, 1046.50].forEach((freq, i) => {
            setTimeout(() => this.playTone(freq, 'square', 0.2, 0.2), i * 150);
        });
    },
    playPad(idx) {
        const freqs = [329.63, 440.00, 554.37, 659.25]; // E4, A4, C#5, E5
        this.playTone(freqs[idx % 4], 'sine', 0.2, 0.3);
    }
};

// --- 2. State & Storage Manager ---
const Storage = {
    data: {
        theme: 'dark-neon',
        sfx: true,
        anim: true,
        stats: {
            gamesPlayed: 0,
            bestReflex: Infinity,
            bestMemory: Infinity,
            bestTap: 0,
            bestEcho: 0,
            bestColor: Infinity,
            bestPop: 0
        },
        achievements: {
            'achv-first': false,
            'achv-reflex': false,
            'achv-memory': false,
            'achv-color': false,
            'achv-pop': false
        },
        unlockedThemes: {
            'sunset': false,
            'cyber': false
        }
    },
    init() {
        const stored = localStorage.getItem('techtots_data');
        if (stored) {
            this.data = { ...this.data, ...JSON.parse(stored) };
            // Ensure nested objects merge correctly
            const parsed = JSON.parse(stored);
            if(parsed.stats) this.data.stats = { ...this.data.stats, ...parsed.stats };
            if(parsed.achievements) this.data.achievements = { ...this.data.achievements, ...parsed.achievements };
        }
    },
    save() {
        localStorage.setItem('techtots_data', JSON.stringify(this.data));
    },
    updateStat(game, score, comparator) {
        this.data.stats.gamesPlayed++;
        let isBest = false;
        
        // comparator determines how better is defined
        // For reflex, lower is better. For memory, lower is better. For tap, higher is better.
        const currentBest = this.data.stats[`best${game}`];
        if (comparator === 'lower' && (score < currentBest || currentBest === Infinity)) {
            this.data.stats[`best${game}`] = score;
            isBest = true;
        } else if (comparator === 'higher' && score > currentBest) {
            this.data.stats[`best${game}`] = score;
            isBest = true;
        }
        
        this.checkAchievements();
        this.checkThemes();
        this.save();
        return isBest;
    },
    checkAchievements() {
        if (this.data.stats.gamesPlayed > 0) this.data.achievements['achv-first'] = true;
        if (this.data.stats.bestReflex <= 300) this.data.achievements['achv-reflex'] = true;
        if (this.data.stats.bestMemory <= 12) this.data.achievements['achv-memory'] = true;
        if (this.data.stats.bestColor <= 1500) this.data.achievements['achv-color'] = true;
        if (this.data.stats.bestPop >= 40) this.data.achievements['achv-pop'] = true;
    },
    checkThemes() {
        // Unlock logic
        if (this.data.stats.bestEcho >= 5000) this.data.unlockedThemes['cyber'] = true;
        if (this.data.stats.bestEcho >= 2000) this.data.unlockedThemes['sunset'] = true; // Simulating level unlock roughly by score
    },
    reset() {
        localStorage.removeItem('techtots_data');
        location.reload();
    }
};

// --- 3. Confetti Visuals ---
const VFX = {
    fireConfetti() {
        if (!Storage.data.anim) return;
        const container = document.getElementById('confetti-container');
        container.innerHTML = '';
        const colors = ['#ec4899', '#8b5cf6', '#06b6d4', '#10b981', '#f59e0b'];
        for (let i = 0; i < 50; i++) {
            const el = document.createElement('div');
            el.className = 'confetti-piece';
            el.style.left = Math.random() * 100 + '%';
            el.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
            el.style.animationDuration = (Math.random() * 1 + 1) + 's';
            el.style.animationDelay = Math.random() * 0.5 + 's';
            container.appendChild(el);
        }
    },
    createBgParticles() {
        const bg = document.getElementById('particles-bg');
        bg.innerHTML = '';
        if (!Storage.data.anim) return;
        for (let i = 0; i < 20; i++) {
            const p = document.createElement('div');
            p.className = 'particle';
            const size = Math.random() * 8 + 4;
            p.style.width = size + 'px';
            p.style.height = size + 'px';
            p.style.left = Math.random() * 100 + 'vw';
            p.style.top = Math.random() * 100 + 'vh';
            p.style.animationDelay = Math.random() * 20 + 's';
            bg.appendChild(p);
        }
    }
};

// --- 4. Games Implementation ---

class ReflexGame {
    constructor(boardEl, onEnd) {
        this.board = boardEl;
        this.onEnd = onEnd;
        this.target = null;
        this.waitTimer = null;
        this.startTime = 0;
        this.gameState = 'idle'; // idle -> waiting -> ready -> resolved
    }
    render() {
        this.board.innerHTML = `
            <div id="pulse-circle" class="glass">TAP</div>
        `;
        this.target = document.getElementById('pulse-circle');
        this.target.addEventListener('mousedown', () => this.handleTap());
        this.target.addEventListener('touchstart', (e) => { e.preventDefault(); this.handleTap(); }, {passive: false});
    }
    start() {
        this.target.className = 'glass waiting';
        this.target.innerText = 'Wait...';
        this.gameState = 'waiting';
        const delay = Math.random() * 3000 + 1500;
        
        this.waitTimer = setTimeout(() => {
            this.gameState = 'ready';
            this.target.className = 'glass ready';
            this.target.innerText = 'NOW!';
            this.startTime = performance.now();
            AudioSys.pop();
        }, delay);
    }
    handleTap() {
        if (this.gameState === 'idle') return;
        
        if (this.gameState === 'waiting') {
            clearTimeout(this.waitTimer);
            this.gameState = 'resolved';
            this.target.className = 'glass failed';
            this.target.innerText = 'Too Soon!';
            AudioSys.fail();
            setTimeout(() => this.onEnd(null, false), 1000);
        } else if (this.gameState === 'ready') {
            const reactTime = Math.floor(performance.now() - this.startTime);
            this.gameState = 'resolved';
            this.target.className = 'glass';
            this.target.innerText = `${reactTime}ms`;
            AudioSys.success();
            setTimeout(() => this.onEnd(reactTime, true), 1000);
        }
    }
    destroy() { clearTimeout(this.waitTimer); }
}

class MemoryGame {
    constructor(boardEl, onEnd, onMove) {
        this.board = boardEl;
        this.onEnd = onEnd;
        this.onMove = onMove;
        this.cards = [];
        this.flipped = [];
        this.moves = 0;
        this.matches = 0;
        this.locked = false;
        // Emojis for matching
        this.icons = ['🤖', '👾', '🚀', '⭐', '💎', '🔥', '⚡', '💣'];
    }
    render() {
        let deck = [...this.icons, ...this.icons];
        deck = deck.sort(() => Math.random() - 0.5); // Shuffle
        
        let html = '<div id="memory-grid">';
        deck.forEach((icon, i) => {
            html += `
                <div class="memory-card" data-index="${i}" data-val="${icon}">
                    <div class="mem-face mem-front">${icon}</div>
                    <div class="mem-face mem-back"></div>
                </div>
            `;
        });
        html += '</div>';
        this.board.innerHTML = html;
        
        document.querySelectorAll('.memory-card').forEach(el => {
            el.addEventListener('click', () => this.flip(el));
        });
    }
    start() { /* Render already setup */ }
    flip(el) {
        if (this.locked || el.classList.contains('flipped') || el.classList.contains('matched')) return;
        
        AudioSys.click();
        el.classList.add('flipped');
        this.flipped.push(el);
        
        if (this.flipped.length === 2) {
            this.moves++;
            this.onMove(this.moves);
            this.checkMatch();
        }
    }
    checkMatch() {
        this.locked = true;
        const [c1, c2] = this.flipped;
        if (c1.dataset.val === c2.dataset.val) {
            AudioSys.success();
            setTimeout(() => {
                c1.classList.add('matched');
                c2.classList.add('matched');
                this.matches++;
                if (this.matches === this.icons.length) {
                    setTimeout(() => this.onEnd(this.moves, true), 500);
                }
                this.resetTurn();
            }, 400);
        } else {
            AudioSys.fail();
            setTimeout(() => {
                c1.classList.remove('flipped');
                c2.classList.remove('flipped');
                this.resetTurn();
            }, 800);
        }
    }
    resetTurn() {
        this.flipped = [];
        this.locked = false;
    }
    destroy() {}
}

class TapGame {
    constructor(boardEl, onEnd, onTick) {
        this.board = boardEl;
        this.onEnd = onEnd;
        this.onTick = onTick;
        this.taps = 0;
        this.timeLeft = 10.0;
        this.timer = null;
        this.active = false;
    }
    render() {
        this.board.innerHTML = `
            <div id="tap-area">
                <span id="tap-count">0</span>
                <p>Taps</p>
            </div>
        `;
        this.tapEl = document.getElementById('tap-area');
        const countSpan = document.getElementById('tap-count');
        
        const doTap = (e) => {
            if(e) e.preventDefault();
            if (!this.active) return;
            this.taps++;
            countSpan.innerText = this.taps;
            AudioSys.pop();
            // Optional: Micro animation via inline transform
            this.tapEl.style.transform = `scale(${Math.random() * 0.05 + 0.9})`;
            setTimeout(() => this.tapEl.style.transform = '', 50);
        };
        
        this.tapEl.addEventListener('mousedown', doTap);
        this.tapEl.addEventListener('touchstart', doTap, {passive: false});
    }
    start() {
        this.active = true;
        this.lastTime = performance.now();
        this.loop();
    }
    loop() {
        if(!this.active) return;
        const now = performance.now();
        const delta = (now - this.lastTime) / 1000;
        this.lastTime = now;
        this.timeLeft -= delta;
        
        if (this.timeLeft <= 0) {
            this.timeLeft = 0;
            this.active = false;
            this.onTick(this.timeLeft.toFixed(1));
            AudioSys.win();
            setTimeout(() => this.onEnd(this.taps, true), 500);
            return;
        }
        
        this.onTick(this.timeLeft.toFixed(1));
        requestAnimationFrame(() => this.loop());
    }
    destroy() { this.active = false; }
}

class RhythmArenaGame {
    constructor(boardEl, onEnd, onTick) {
        this.board = boardEl;
        this.onEnd = onEnd;
        this.onTick = onTick; 
        
        this.mode = 'solo';
        this.player = 1;
        this.p1Score = 0;
        this.customTrack = [];
        this.state = 'lobby'; 
    }
    
    render() {
        this.board.innerHTML = `
            <div id="echo-lobby" style="text-align:center; padding: 20px; width:100%;">
                <h3 style="margin-bottom:24px;">Select Mode</h3>
                <button class="primary-btn map-btn" data-m="solo" style="margin-bottom:12px; width:100%;">Solo Campaign</button>
                <button class="primary-btn map-btn" data-m="vs" style="margin-bottom:12px; width:100%;">1v1 Hotseat Battle</button>
                <button class="primary-btn map-btn" data-m="memory" style="width:100%;">Memory Battle</button>
            </div>
            <div id="echo-game-container" class="hidden" style="width:240px; position:relative;">
                 <div class="health-bar-container"><div id="rhythm-health" class="health-bar-fill"></div></div>
                 <div id="rhythm-feedback"></div>
                 <div id="echo-board">
                    <div class="echo-pad" id="echo-pad-0" data-idx="0"></div>
                    <div class="echo-pad" id="echo-pad-1" data-idx="1"></div>
                    <div class="echo-pad" id="echo-pad-2" data-idx="2"></div>
                    <div class="echo-pad" id="echo-pad-3" data-idx="3"></div>
                 </div>
            </div>
        `;
        document.querySelectorAll('.map-btn').forEach(b => {
            b.onclick = () => this.prepMode(b.dataset.m);
        });
        
        this.pads = document.querySelectorAll('.echo-pad');
        this.pads.forEach(pad => {
            const press = (e) => { e.preventDefault(); this.handleHit(parseInt(pad.dataset.idx)); };
            pad.addEventListener('mousedown', press);
            pad.addEventListener('touchstart', press, {passive: false});
        });
        
        this.boardContainer = document.getElementById('echo-game-container');
        this.lobbyContainer = document.getElementById('echo-lobby');
        this.feedbackEl = document.getElementById('rhythm-feedback');
        this.healthEl = document.getElementById('rhythm-health');
    }
    
    start() {
        this.lobbyContainer.classList.remove('hidden');
        this.boardContainer.classList.add('hidden');
        this.onTick({ lvl: "Lobby", combo: 0, acc: 100, score: 0 });
    }
    
    prepMode(m) {
        AudioSys.click();
        this.mode = m;
        this.lobbyContainer.classList.add('hidden');
        this.boardContainer.classList.remove('hidden');
        this.player = 1;
        this.startLevel(1);
    }
    
    startLevel(lvl) {
        this.level = lvl;
        this.state = 'playing';
        this.combo = 0;
        this.hits = 0;
        this.totalHits = 0;
        this.health = 100;
        this.score = 0;
        this.bpm = 80 + (lvl * 15);
        this.beatMs = 60000 / this.bpm;
        
        this.track = [];
        if (this.mode === 'memory' && this.player === 1) {
            this.state = 'making';
            this.showFeedback("Make a Beat!");
            this.startTime = performance.now();
            this.bgmTimer = setInterval(() => this.playMetronome(), this.beatMs);
            setTimeout(() => this.finishMaking(), this.beatMs * 16);
        } else if (this.mode === 'memory' && this.player === 2) {
            this.track = this.customTrack;
            this.playTrack();
        } else {
            let targetTime = 2000;
            for(let i=0; i< (12 + lvl*4); i++) {
                this.track.push({ time: targetTime, pad: Math.floor(Math.random()*4), active: true });
                targetTime += this.beatMs * (Math.random() > 0.5 ? 1 : 0.5);
            }
            this.playTrack();
        }
    }
    
    playMetronome() {
        if(this.state !== 'playing' && this.state !== 'making') return;
        AudioSys.playTone(150, 'sine', 0.1, 0.4);
        let eb = document.getElementById('echo-board');
        if(eb) {
             eb.classList.add('beat-pulse');
             setTimeout(() => eb.classList.remove('beat-pulse'), 150);
        }
    }
    
    playTrack() {
        this.showFeedback(this.player === 2 ? "Player 2 Go!" : "Level " + this.level);
        this.startTime = performance.now();
        this.nextNoteIdx = 0;
        this.tickLoop = requestAnimationFrame(() => this.gameLoop());
        this.bgmTimer = setInterval(() => this.playMetronome(), this.beatMs);
    }
    
    gameLoop() {
        if(this.state !== 'playing') return;
        
        let now = performance.now();
        let elapsed = now - this.startTime;
        
        for(let i = this.nextNoteIdx; i < this.track.length; i++) {
            let note = this.track[i];
            if(!note.active) continue;
            
            let timeDiff = note.time - elapsed;
            if (timeDiff < 600 && timeDiff > 400 && this.pads[note.pad]) {
                this.pads[note.pad].style.boxShadow = 'inset 0 0 20px white';
            }
            if (timeDiff < 0 && this.pads[note.pad]) this.pads[note.pad].style.boxShadow = '';
            
            if (elapsed > note.time + 300 && note.active) {
                note.active = false;
                this.nextNoteIdx++;
                this.registerHit('miss');
            }
        }
        
        if (this.nextNoteIdx >= this.track.length && this.track.length > 0 && elapsed > this.track[this.track.length-1].time + 1000) {
            this.endLevel(true);
            return;
        }
        
        this.tickLoop = requestAnimationFrame(() => this.gameLoop());
    }
    
    handleHit(padIdx) {
        if(this.state === 'making') {
            let elapsed = performance.now() - this.startTime;
            this.customTrack.push({ time: Math.round(elapsed), pad: padIdx, active: true });
            AudioSys.playPad(padIdx);
            this.pads[padIdx].classList.add('active');
            setTimeout(() => this.pads[padIdx].classList.remove('active'), 100);
            return;
        }
        
        if(this.state !== 'playing') return;
        
        AudioSys.playPad(padIdx);
        this.pads[padIdx].classList.add('active');
        setTimeout(() => this.pads[padIdx].classList.remove('active'), 100);
        
        let now = performance.now() - this.startTime;
        let hitNote = null;
        let p = this.nextNoteIdx;
        while(p < this.track.length && hitNote === null) {
             if(this.track[p].active && this.track[p].pad === padIdx) hitNote = this.track[p];
             p++;
        }
        
        if(hitNote) {
            let diff = Math.abs(hitNote.time - now);
            if (diff <= 120) { hitNote.active = false; this.nextNoteIdx++; this.registerHit('perfect'); }
            else if (diff <= 300) { hitNote.active = false; this.nextNoteIdx++; this.registerHit('good'); }
            else { this.registerHit('miss'); }
        } else {
            this.registerHit('miss');
        }
    }
    
    registerHit(type) {
        this.totalHits++;
        if (type === 'perfect') {
            this.combo++;
            this.hits++;
            this.score += 100 * (1 + Math.floor(this.combo / 5));
            this.showFeedback("Perfect!", 'feedback-perfect');
            this.health = Math.min(100, this.health + 5);
        } else if (type === 'good') {
            this.combo++;
            this.hits += 0.5;
            this.score += 50 * (1 + Math.floor(this.combo / 5));
            this.showFeedback("Good", 'feedback-good');
            this.health = Math.min(100, this.health + 2);
        } else {
            this.combo = 0;
            this.showFeedback("Miss", 'feedback-miss');
            this.health -= 15;
            AudioSys.fail();
        }
        
        this.healthEl.style.width = this.health + '%';
        let acc = Math.floor((this.hits / this.totalHits) * 100) || 0;
        this.onTick({ lvl: this.level, combo: this.combo, acc: acc, score: this.score });
        
        if (this.health <= 0) this.endLevel(false);
    }
    
    showFeedback(text, cls = 'feedback-perfect') {
        this.feedbackEl.innerText = text;
        this.feedbackEl.className = cls;
        this.feedbackEl.style.animation = 'none';
        void this.feedbackEl.offsetWidth;
        this.feedbackEl.style.animation = null;
    }
    
    finishMaking() {
        this.state = 'idle';
        clearInterval(this.bgmTimer);
        this.player = 2;
        alert("Track saved! Hand device to Player 2");
        this.startLevel(1);
    }
    
    endLevel(cleared) {
        this.state = 'idle';
        clearInterval(this.bgmTimer);
        cancelAnimationFrame(this.tickLoop);
        
        setTimeout(() => {
            if (!cleared) {
                 if (this.mode === 'vs' && this.player === 1) {
                     alert(`Player 1 died with ${this.score}. Player 2 turn!`);
                     this.p1Score = this.score;
                     this.player = 2;
                     this.startLevel(1);
                 } else {
                     let finalScore = this.mode === 'vs' ? Math.max(this.score, this.p1Score) : this.score;
                     if(this.mode === 'vs') alert(this.score > this.p1Score ? "Player 2 Wins!" : "Player 1 Wins!");
                     this.onEnd(finalScore, true);
                 }
            } else {
                 if (this.mode === 'solo') {
                      AudioSys.success();
                      this.startLevel(this.level + 1);
                 } else if (this.mode === 'vs') {
                      if (this.player === 1) {
                           alert(`Player 1 scored ${this.score}. Player 2 turn!`);
                           this.p1Score = this.score;
                           this.player = 2;
                           this.startLevel(1);
                      } else {
                           alert(this.score > this.p1Score ? "Player 2 Wins!" : "Player 1 Wins!");
                           this.onEnd(Math.max(this.score, this.p1Score), true);
                      }
                 } else if (this.mode === 'memory') {
                      AudioSys.win();
                      this.onEnd(this.score, true);
                 }
            }
        }, 1000);
    }
    
    destroy() {
        this.state = 'idle';
        clearInterval(this.bgmTimer);
        cancelAnimationFrame(this.tickLoop);
    }
}

class ColorGame {
    constructor(boardEl, onEnd) {
        this.board = boardEl;
        this.onEnd = onEnd;
        this.round = 0;
        this.maxRounds = 5;
        this.startTime = 0;
        this.totalTime = 0;
    }
    render() {
        this.board.innerHTML = '<div id="color-grid"></div>';
        this.gridEl = document.getElementById('color-grid');
    }
    start() {
        this.round = 0;
        this.totalTime = 0;
        this.nextRound();
    }
    nextRound() {
        this.round++;
        if (this.round > this.maxRounds) {
            this.onEnd(Math.floor(this.totalTime), true);
            return;
        }
        
        this.gridEl.innerHTML = '';
        const baseH = Math.floor(Math.random() * 360);
        const baseS = 60 + Math.floor(Math.random() * 20);
        const baseL = 40 + Math.floor(Math.random() * 20);
        
        const diff = Math.max(2, 12 - this.round); // Gets harder
        const oddIdx = Math.floor(Math.random() * 9);
        
        for (let i = 0; i < 9; i++) {
            const box = document.createElement('div');
            box.className = 'color-box';
            if (i === oddIdx) {
                box.style.backgroundColor = `hsl(${baseH}, ${baseS}%, ${baseL + diff}%)`;
                box.onclick = () => {
                    this.totalTime += performance.now() - this.roundStartTime;
                    AudioSys.pop();
                    this.nextRound();
                };
            } else {
                box.style.backgroundColor = `hsl(${baseH}, ${baseS}%, ${baseL}%)`;
                box.onclick = () => AudioSys.fail();
            }
            this.gridEl.appendChild(box);
        }
        this.roundStartTime = performance.now();
    }
    destroy() {}
}

class PopGame {
    constructor(boardEl, onEnd, onTick) {
        this.board = boardEl;
        this.onEnd = onEnd;
        this.onTick = onTick;
        this.score = 0;
        this.timeLeft = 15.0;
        this.active = false;
    }
    render() {
        this.board.innerHTML = '<div id="pop-area"></div>';
        this.areaEl = document.getElementById('pop-area');
    }
    start() {
        this.active = true;
        this.score = 0;
        this.timeLeft = 15.0;
        this.lastTime = performance.now();
        this.spawnDot();
        this.loop();
    }
    spawnDot() {
        if (!this.active) return;
        const dot = document.createElement('div');
        dot.className = 'pop-dot';
        dot.innerText = Math.floor(Math.random() * 9) + 1;
        
        const size = 60;
        const x = Math.random() * (this.areaEl.offsetWidth - size);
        const y = Math.random() * (this.areaEl.offsetHeight - size);
        
        dot.style.left = x + 'px';
        dot.style.top = y + 'px';
        
        dot.onclick = (e) => {
            e.stopPropagation();
            this.score++;
            AudioSys.pop();
            dot.remove();
            this.spawnDot();
        };
        
        this.areaEl.appendChild(dot);
        
        // Dot disappears after 1.5s if not popped
        setTimeout(() => {
            if (dot.parentElement) {
                dot.remove();
                this.spawnDot();
            }
        }, 1500);
    }
    loop() {
        if (!this.active) return;
        const now = performance.now();
        const delta = (now - this.lastTime) / 1000;
        this.lastTime = now;
        this.timeLeft -= delta;
        
        if (this.timeLeft <= 0) {
            this.active = false;
            this.onTick(0);
            this.onEnd(this.score, true);
            return;
        }
        
        this.onTick(this.timeLeft.toFixed(1));
        requestAnimationFrame(() => this.loop());
    }
    destroy() { this.active = false; }
}

// --- 5. Application Router & UI Controller ---
const App = {
    currentGameType: null,
    gameInstance: null,
    
    // DOM Elements
    hubView: document.getElementById('hub-view'),
    gameView: document.getElementById('game-view'),
    gameBoard: document.getElementById('game-board'),
    overlay: document.getElementById('game-overlay'),
    
    init() {
        Storage.init();
        this.applyTheme(Storage.data.theme);
        this.applySettingsUI();
        this.updateHubStats();
        VFX.createBgParticles();
        
        // Setup initial user interaction for AudioContext (Browser policy)
        document.body.addEventListener('click', () => {
            if(audioCtx.state === 'suspended') audioCtx.resume();
        }, { once: true });

        this.bindEvents();
    },
    
    applyTheme(theme) {
        document.body.setAttribute('data-theme', theme);
        Storage.data.theme = theme;
        Storage.save();
        document.querySelectorAll('.theme-btn').forEach(b => {
            b.classList.toggle('active', b.dataset.setTheme === theme);
        });
    },
    
    applySettingsUI() {
        AudioSys.enabled = Storage.data.sfx;
        document.getElementById('toggle-sfx').checked = Storage.data.sfx;
        
        document.getElementById('toggle-anim').checked = Storage.data.anim;
        
        const audioBtn = document.getElementById('btn-audio');
        if(!AudioSys.enabled) {
            audioBtn.innerHTML = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="11" y1="5" x2="11" y2="19"></line><line x1="1" y1="1" x2="23" y2="23"></line><path d="M9 9l-3 3H2v5h4l5 5V5z"></path></svg>`;
            audioBtn.dataset.tooltip = "Sound Off";
            audioBtn.style.color = "var(--text-secondary)";
        }
    },
    
    updateHubStats() {
        // High scores on cards
        const fm = (val, ext) => val === Infinity || val === 0 ? `-- ${ext}` : `${val} ${ext}`;
        document.getElementById('best-reflex').innerText = 'PB: ' + fm(Storage.data.stats.bestReflex, 'ms');
        document.getElementById('best-memory').innerText = 'PB: ' + fm(Storage.data.stats.bestMemory, 'moves');
        document.getElementById('best-tap').innerText = 'PB: ' + fm(Storage.data.stats.bestTap, 'taps');
        document.getElementById('best-echo').innerText = 'PB: ' + fm(Storage.data.stats.bestEcho, 'levels');
        document.getElementById('best-color').innerText = 'PB: ' + fm(Storage.data.stats.bestColor, 'ms');
        document.getElementById('best-pop').innerText = 'PB: ' + fm(Storage.data.stats.bestPop, 'pops');
        
        // Global Stats
        document.getElementById('global-games-count').innerText = Storage.data.stats.gamesPlayed;
        
        // Check Themes
        Storage.checkThemes();
        ['sunset', 'cyber'].forEach(t => {
            let el = document.getElementById('theme-btn-' + t);
            if (el) {
                if (Storage.data.unlockedThemes && Storage.data.unlockedThemes[t]) {
                    el.classList.remove('locked');
                    el.innerText = t === 'sunset' ? 'Sunset Glow' : 'Cyber Grid';
                } else {
                    el.classList.add('locked');
                }
            }
        });
        
        let unlocked = 0;
        Object.keys(Storage.data.achievements).forEach(id => {
            const el = document.getElementById(id);
            if(Storage.data.achievements[id]) {
                unlocked++;
                if(el) el.classList.remove('disabled');
            }
        });
        document.getElementById('global-achievements-count').innerText = `${unlocked}/5`;
        document.getElementById('achv-counter').innerText = `${unlocked}/5`;
    },
    
    bindEvents() {
        // Build Navigation
        document.getElementById('btn-back-hub').onclick = () => this.switchView('hub');
        document.getElementById('btn-result-hub').onclick = () => {
            this.closeModals();
            this.switchView('hub');
        };
        
        // Modals
        const openModal = (id) => { AudioSys.click(); document.getElementById(id).classList.remove('hidden'); };
        const closeAll = () => document.querySelectorAll('.modal-backdrop').forEach(m => m.classList.add('hidden'));
        
        document.getElementById('btn-settings').onclick = () => openModal('modal-settings');
        document.getElementById('btn-stats').onclick = () => openModal('modal-stats');
        document.querySelectorAll('.close-modal-btn').forEach(btn => {
            btn.onclick = () => { AudioSys.click(); closeAll(); };
        });
        
        this.closeModals = closeAll;

        // Settings Toggles
        document.getElementById('toggle-sfx').onchange = (e) => {
            Storage.data.sfx = e.target.checked;
            Storage.save();
            this.applySettingsUI();
        };
        document.getElementById('toggle-anim').onchange = (e) => {
            Storage.data.anim = e.target.checked;
            Storage.save();
            VFX.createBgParticles(); // Refresh particles
        };
        document.getElementById('btn-audio').onclick = () => {
            document.getElementById('toggle-sfx').click(); // trigger switch
        };
        
        // Audio & Theme Selectors
        document.querySelectorAll('.theme-btn').forEach(btn => {
            btn.onclick = () => { 
                if(btn.classList.contains('locked')) return;
                AudioSys.click(); this.applyTheme(btn.dataset.setTheme); 
            };
        });
        
        document.getElementById('clear-data-btn').onclick = () => {
            if(confirm("Are you sure you want to delete all your progress?")) Storage.reset();
        };
        
        // Game Cards selection
        document.querySelectorAll('.game-card').forEach(card => {
            card.onclick = () => {
                AudioSys.click();
                this.loadGame(card.dataset.game);
                this.switchView('game');
            };
        });
        
        // Game Actions
        document.getElementById('btn-game-action').onclick = () => {
            AudioSys.click();
            this.startGame();
        };
        
        document.getElementById('btn-replay').onclick = () => {
            AudioSys.click();
            closeAll();
            this.loadGame(this.currentGameType); // Reset UI
            this.startGame(); // Immediate start for quick retry
        };
        
        document.getElementById('btn-share').onclick = () => this.shareScore();
    },
    
    switchView(view) {
        if(this.gameInstance && view === 'hub') this.gameInstance.destroy();
        
        if (view === 'hub') {
            this.updateHubStats();
            this.gameView.classList.remove('active-view');
            this.gameView.classList.add('hidden-view');
            setTimeout(() => {
                this.hubView.classList.remove('hidden-view');
                this.hubView.classList.add('active-view');
            }, 50);
        } else {
            this.hubView.classList.remove('active-view');
            this.hubView.classList.add('hidden-view');
            setTimeout(() => {
                this.gameView.classList.remove('hidden-view');
                this.gameView.classList.add('active-view');
            }, 50);
        }
    },
    
    // Config mappings for Games
    loadGame(type) {
        this.currentGameType = type;
        this.overlay.classList.add('active-overlay'); // Show overlay
        this.overlay.querySelector('h3').innerText = 'Ready?';
        this.overlay.querySelector('button').innerText = 'Start Challenge';
        
        const titleEl = document.getElementById('current-game-title');
        const m1L = document.getElementById('metric-1-label');
        const m1V = document.getElementById('metric-1-value');
        const m2L = document.getElementById('metric-2-label');
        const m2V = document.getElementById('metric-2-value');
        
        // Resets and metric hiding
        m1V.innerText = '0'; m2V.innerText = '--';
        document.getElementById('metric-3-container').classList.add('hidden');
        document.getElementById('metric-4-container').classList.add('hidden');
        
        const endCtx = (score, isWin) => this.handleGameEnd(score, isWin);

        if (type === 'reflex') {
            titleEl.innerText = "Reflex Pulse";
            this.overlay.querySelector('p').innerText = "Wait for the green signal. Tap as fast as you can!";
            m1L.innerText = "Speed";  m1V.innerText = "0 ms";
            m2L.innerText = "Status"; m2V.innerText = "Ready";
            this.gameInstance = new ReflexGame(this.gameBoard, endCtx);
        } 
        else if (type === 'memory') {
            titleEl.innerText = "Memory Flip";
            this.overlay.querySelector('p').innerText = "Match all pairs in the fewest moves possible.";
            m1L.innerText = "Moves"; m1V.innerText = "0";
            m2L.innerText = "Pairs"; m2V.innerText = "8";
            this.gameInstance = new MemoryGame(this.gameBoard, endCtx, (moves) => {
                m1V.innerText = moves;
            });
        }
        else if (type === 'tap') {
            titleEl.innerText = "Speed Tap";
            this.overlay.querySelector('p').innerText = "Tap the circle as many times as you can in 10s.";
            m1L.innerText = "Taps"; m1V.innerText = "0";
            m2L.innerText = "Time"; m2V.innerText = "10.0s";
            this.gameInstance = new TapGame(this.gameBoard, endCtx, (time) => {
                m2V.innerText = time + 's';
                m1V.innerText = this.gameInstance.taps;
            });
        }
        else if (type === 'echo') {
            titleEl.innerText = "Rhythm Arena";
            this.overlay.classList.remove('active-overlay'); // handled natively by inner lobby
            m1L.innerText = "Score"; m1V.innerText = "0";
            m2L.innerText = "Lvl"; m2V.innerText = "1";
            
            // Enable Extra metrics
            document.getElementById('metric-3-container').classList.remove('hidden');
            document.getElementById('metric-4-container').classList.remove('hidden');
            let m3V = document.getElementById('metric-3-value');
            let m4V = document.getElementById('metric-4-value');
            
            this.gameInstance = new RhythmArenaGame(this.gameBoard, endCtx, (tickData) => {
                m1V.innerText = tickData.score;
                m2V.innerText = tickData.lvl;
                m3V.innerText = tickData.combo + 'x';
                m4V.innerText = tickData.acc + '%';
            });
        }
        else if (type === 'color') {
            titleEl.innerText = "Color Match";
            this.overlay.querySelector('p').innerText = "Find the square with a slightly different color! 5 rounds.";
            m1L.innerText = "Time"; m1V.innerText = "0 ms";
            m2L.innerText = "Round"; m2V.innerText = "1/5";
            this.gameInstance = new ColorGame(this.gameBoard, (totalTime) => {
                endCtx(totalTime, true);
            });
        }
        else if (type === 'pop') {
            titleEl.innerText = "Number Pop";
            this.overlay.querySelector('p').innerText = "Pop as many dots as you can in 15 seconds!";
            m1L.innerText = "Pops"; m1V.innerText = "0";
            m2L.innerText = "Time"; m2V.innerText = "15.0s";
            this.gameInstance = new PopGame(this.gameBoard, endCtx, (time) => {
                m2V.innerText = time + 's';
                m1V.innerText = this.gameInstance.score;
            });
        }
        
        // Setup initial DOM for the game
        this.gameInstance.render();
    },
    
    startGame() {
        this.overlay.classList.remove('active-overlay');
        this.gameInstance.start();
    },
    
    handleGameEnd(score, isWin) {
        // If it's a false start/fail without valid score
        if (!isWin) {
            this.overlay.classList.add('active-overlay');
            this.overlay.querySelector('h3').innerText = 'Too Soon!';
            this.overlay.querySelector('p').innerText = 'You tapped before the signal. Try again.';
            this.overlay.querySelector('button').innerText = 'Retry';
            this.gameInstance.render(); // Reset board
            return;
        }

        // Win state handling
        AudioSys.win();
        VFX.fireConfetti();
        
        const modal = document.getElementById('modal-result');
        const valEl = document.getElementById('result-score-value');
        const bestEl = document.getElementById('result-best-text');
        
        let typeToCapital = this.currentGameType.charAt(0).toUpperCase() + this.currentGameType.slice(1);
        let comparator = (this.currentGameType === 'tap' || this.currentGameType === 'echo') ? 'higher' : 'lower';
        
        const isBest = Storage.updateStat(typeToCapital, score, comparator);
        
        let txtScore = score;
        if(this.currentGameType === 'reflex') txtScore += ' ms';
        if(this.currentGameType === 'memory') txtScore += ' moves';
        if(this.currentGameType === 'echo') txtScore += ' pts';
        if(this.currentGameType === 'color') txtScore += ' ms';
        if(this.currentGameType === 'pop') txtScore += ' pops';
        
        valEl.innerText = txtScore;
        bestEl.style.display = isBest ? 'block' : 'none';
        
        this.lastScoreFormatted = `I scored ${txtScore} in ${typeToCapital} on TechTots Arcade!`;
        
        setTimeout(() => modal.classList.remove('hidden'), 500);
    },
    
    async shareScore() {
        const shareData = {
            title: 'TechTots Arcade',
            text: this.lastScoreFormatted,
            url: window.location.href
        };
        
        if (navigator.share) {
            try {
                await navigator.share(shareData);
            } catch (err) { }
        } else {
            // Fallback to clipboard
            navigator.clipboard.writeText(shareData.text + " " + shareData.url).then(() => {
                const btn = document.getElementById('btn-share').querySelector('span');
                const orig = btn.innerText;
                btn.innerText = "Copied!";
                setTimeout(() => btn.innerText = orig, 2000);
            });
        }
    }
};

// --- Boot Application ---
document.addEventListener('DOMContentLoaded', () => {
    App.init();
});
