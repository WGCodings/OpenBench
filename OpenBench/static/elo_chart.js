// Elo progress chart. Left axis: Elo of each passed SPRT. Right axis: running total of those,
// with error bars, and fixed-game "progression" tests as anchors. Pure SVG, no libraries.

(() => {

    const NS   = 'http://www.w3.org/2000/svg';
    const data = JSON.parse(document.getElementById('elo-data').textContent);

    const svg  = document.getElementById('elo-chart');
    const wrap = document.getElementById('elo-chart-wrap');
    const tip  = document.getElementById('elo-tooltip');

    const selEngine = document.getElementById('elo-engine');
    const selTC     = document.getElementById('elo-tc');
    const boxReg    = document.getElementById('elo-show-regression');
    const boxAnchor = document.getElementById('elo-show-anchors');

    const fmt  = (x, d=2) => (x > 0 ? '+' : '') + x.toFixed(d);
    const make = (tag, attrs={}, text) => {
        const node = document.createElementNS(NS, tag);
        for (const k in attrs) node.setAttribute(k, attrs[k]);
        if (text !== undefined) node.textContent = text;
        return node;
    };

    // # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # #
    //  Controls
    // # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # #

    function fill_controls() {

        const counts = {};
        data.filter(x => x.kind !== 'anchor').forEach(x => counts[x.engine] = (counts[x.engine] || 0) + 1);
        data.forEach(x => counts[x.engine] = counts[x.engine] || 0);

        const engines = Object.keys(counts).sort((a, b) => counts[b] - counts[a] || a.localeCompare(b));
        selEngine.innerHTML = engines.map(e => `<option value="${e}">${e} (${counts[e]})</option>`).join('');

        const tcs = [...new Set(data.map(x => x.tc))].sort();
        selTC.innerHTML = ['<option value="">All</option>'].concat(tcs.map(t => `<option value="${t}">${t}</option>`)).join('');
    }

    // # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # #
    //  Data
    // # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # #

    function compute() {

        const selected = data.filter(x => x.engine === selEngine.value && (!selTC.value || x.tc === selTC.value));

        const chain = selected
            .filter(x => x.kind === 'gain' || (x.kind === 'regression' && boxReg.checked))
            .sort((a, b) => a.time - b.time || a.id - b.id);

        let sum = 0, sq = 0;
        chain.forEach(x => {
            sum += x.elo; sq += x.error * x.error;
            x.total = sum; x.total_error = Math.sqrt(sq);
        });

        const anchors = !boxAnchor.checked ? [] : selected.filter(x => x.kind === 'anchor').map(a => {

            // Where the running total stood at the anchor's base. Either the latest passed
            // test that produced that version, or, when the chain was built on top of it,
            // the point just before the first test that used it as a base
            let base  = chain.filter(x => x.dev === a.base && x.time <= a.time).pop();
            let start = base ? base.total : null;

            if (!base) {
                const first = chain.find(x => x.base === a.base && x.time <= a.time);
                if (first) { base = first; start = first.total - first.elo; }
            }

            const dev = chain.filter(x => x.dev === a.dev && x.time <= a.time).pop();

            return {
                ...a,
                base_point : base,
                floating   : start === null,
                y          : (start === null ? 0 : start) + a.elo,
                predicted  : start !== null && dev ? dev.total - start : null,
            };
        });

        return { chain, anchors };
    }

    // # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # #
    //  Scales
    // # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # #

    function nice_step(span, target) {
        const raw = span / target, mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag;
        return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * mag;
    }

    function ticks(min, max, target=6) {
        const step = nice_step(max - min, target), out = [];
        for (let v = Math.ceil(min / step - 1e-9) * step; v <= max + 1e-9; v += step)
            out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
        return { values : out, step };
    }

    // Both axes include zero, and are stretched so that their zeros line up
    function align_zero(a, b) {
        for (const r of [a, b]) { r.min = Math.min(r.min, 0); r.max = Math.max(r.max, 0); if (r.max - r.min < 1e-6) r.max = r.min + 1; }
        const fa = -a.min / (a.max - a.min), fb = -b.min / (b.max - b.min), f = Math.max(fa, fb);
        for (const r of [a, b]) if (f > 0 && f < 1 && r.max > 0) r.min = Math.min(r.min, -f / (1 - f) * r.max);
        // A range that is all negative cannot hold a zero fraction; the other range then leads
        for (const r of [a, b]) if (r.max <= 0) r.max = Math.max(1e-6, -r.min * f / (1 - f || 1));
    }

    const DAY = 86400;
    function time_ticks(min, max, width) {
        const steps = [1, 2, 7, 14, 30, 61, 91, 182, 365, 730].map(d => d * DAY);
        const want  = Math.max(2, Math.floor(width / 110));
        const step  = steps.find(s => (max - min) / s <= want) || steps[steps.length - 1];
        const out   = [];
        for (let t = Math.ceil(min / step) * step; t <= max; t += step) out.push(t);
        return { values : out, long : (max - min) > 300 * DAY };
    }

    // # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # #
    //  Drawing
    // # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # #

    const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&' : '&amp;', '<' : '&lt;', '>' : '&gt;', '"' : '&quot;' }[c]));

    function show_tip(text, px, py) {
        const [title, ...rest] = text.split('\n');
        tip.innerHTML = `<b class="tip-title">${esc(title)}</b>${esc(rest.join('\n'))}`;
        tip.hidden = false;
        const w = wrap.clientWidth, tw = tip.offsetWidth, th = tip.offsetHeight;
        tip.style.left = Math.max(4, Math.min(w - tw - 4, px + 14 > w - tw ? px - tw - 14 : px + 14)) + 'px';
        tip.style.top  = Math.max(4, py - th - 10) + 'px';
    }

    function test_text(x) {
        const lines = [
            `${x.name}  (#${x.id})`,
            `vs ${x.base_name}`,
            `${x.kind === 'anchor' ? 'Measured' : 'Elo'}: ${fmt(x.elo)} +- ${x.error.toFixed(2)}  (95%)`,
            `Games: ${x.games.toLocaleString()}   TC: ${x.tc}`,
        ];
        if (x.kind !== 'anchor') lines.push(`SPRT bounds: [${x.bounds[0]}, ${x.bounds[1]}]`);
        if (x.total !== undefined) lines.push(`Running total: ${fmt(x.total)} +- ${x.total_error.toFixed(2)}`);
        return lines.join('\n');
    }

    function anchor_text(a) {
        const lines = [
            `Progression test #${a.id}`,
            `${a.name}  vs  ${a.base_name}`,
            `Measured: ${fmt(a.elo)} +- ${a.error.toFixed(2)}  (95%, ${a.games.toLocaleString()} games)`,
        ];
        if (a.floating) lines.push('Base was not a passed SPRT, so this is drawn from zero');
        else if (a.predicted !== null) lines.push(`SPRT gains over the same span: ${fmt(a.predicted)}`);
        return lines.join('\n');
    }

    function draw() {

        const { chain, anchors } = compute();
        const empty = document.getElementById('elo-empty');
        empty.hidden = chain.length > 0;

        const width = Math.max(320, wrap.clientWidth), height = 520;
        const m = { l : 58, r : 62, t : 16, b : 44 };
        svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
        svg.replaceChildren();
        tip.hidden = true;

        if (!chain.length && !anchors.length) return;

        // Domains
        const all_t = chain.map(x => x.time).concat(anchors.map(x => x.time));
        let t0 = Math.min(...all_t), t1 = Math.max(...all_t);
        if (t1 - t0 < DAY) { t0 -= DAY; t1 += DAY; }
        const pad = (t1 - t0) * 0.03; t0 -= pad; t1 += pad;

        const left  = { min : Math.min(0, ...chain.map(x => x.elo)), max : Math.max(0, ...chain.map(x => x.elo)) };
        const right = { min : Math.min(0, ...chain.map(x => x.total - x.total_error), ...anchors.map(x => x.y - x.error)),
                        max : Math.max(0, ...chain.map(x => x.total + x.total_error), ...anchors.map(x => x.y + x.error)) };

        for (const r of [left, right]) { const p = (r.max - r.min) * 0.08 || 0.5; r.max += p; if (r.min < 0) r.min -= p; }
        align_zero(left, right);

        const X  = t => m.l + (width - m.l - m.r) * (t - t0) / (t1 - t0);
        const YL = v => m.t + (height - m.t - m.b) * (left.max  - v) / (left.max  - left.min);
        const YR = v => m.t + (height - m.t - m.b) * (right.max - v) / (right.max - right.min);

        // Grid, and the left axis, which sets the gridlines
        const lt = ticks(left.min, left.max), rt = ticks(right.min, right.max);

        lt.values.forEach(v => {
            svg.append(make('line', { class : v === 0 ? 'zero' : 'grid', x1 : m.l, x2 : width - m.r, y1 : YL(v), y2 : YL(v) }));
        });

        const gl = make('g', { class : 'axis-left' }), gr = make('g', { class : 'axis-right' });
        lt.values.forEach(v => gl.append(make('text', { x : m.l - 8, y : YL(v) + 4, 'text-anchor' : 'end' }, fmt(v, lt.step < 1 ? 1 : 0).replace(/^\+(?=0$)/, ''))));
        rt.values.forEach(v => gr.append(make('text', { x : width - m.r + 8, y : YR(v) + 4, 'text-anchor' : 'start' }, fmt(v, rt.step < 1 ? 1 : 0).replace(/^\+(?=0$)/, ''))));
        svg.append(gl, gr);

        svg.append(make('text', { class : 'axis-title-left',  x : 14, y : m.t + (height - m.t - m.b) / 2, transform : `rotate(-90 14 ${m.t + (height - m.t - m.b) / 2})`, 'text-anchor' : 'middle' }, 'Elo per test'));
        svg.append(make('text', { class : 'axis-title-right', x : width - 12, y : m.t + (height - m.t - m.b) / 2, transform : `rotate(90 ${width - 12} ${m.t + (height - m.t - m.b) / 2})`, 'text-anchor' : 'middle' }, 'Running total (Elo)'));

        // Time axis
        const tt = time_ticks(t0, t1, width - m.l - m.r);
        tt.values.forEach(t => {
            const label = new Date(t * 1000).toLocaleDateString(undefined, tt.long ? { month : 'short', year : '2-digit' } : { month : 'short', day : 'numeric' });
            svg.append(make('line', { class : 'grid', x1 : X(t), x2 : X(t), y1 : height - m.b, y2 : height - m.b + 5 }));
            svg.append(make('text', { x : X(t), y : height - m.b + 20, 'text-anchor' : 'middle' }, label));
        });

        // Running total: line, then error bars on top
        if (chain.length) {
            svg.append(make('polyline', { class : 'total-line', points : chain.map(x => `${X(x.time)},${YR(x.total)}`).join(' ') }));
            chain.forEach(x => {
                const px = X(x.time);
                svg.append(make('line', { class : 'total-bar', x1 : px, x2 : px, y1 : YR(x.total - x.total_error), y2 : YR(x.total + x.total_error) }));
                svg.append(make('line', { class : 'total-bar', x1 : px - 3, x2 : px + 3, y1 : YR(x.total - x.total_error), y2 : YR(x.total - x.total_error) }));
                svg.append(make('line', { class : 'total-bar', x1 : px - 3, x2 : px + 3, y1 : YR(x.total + x.total_error), y2 : YR(x.total + x.total_error) }));
            });
        }

        // Anchors
        anchors.forEach(a => {
            const px = X(a.time), py = YR(a.y);
            if (a.base_point)
                svg.append(make('line', { class : 'anchor-link', x1 : X(a.base_point.time), y1 : YR(a.y - a.elo), x2 : px, y2 : py }));
            svg.append(make('line', { class : 'anchor-bar', x1 : px, x2 : px, y1 : YR(a.y - a.error), y2 : YR(a.y + a.error) }));
            svg.append(make('path', { class : 'anchor' + (a.floating ? ' floating' : ''), d : `M${px} ${py - 7}L${px + 7} ${py}L${px} ${py + 7}L${px - 7} ${py}Z` }));
        });

        // Per test Elo
        chain.forEach(x => svg.append(make('circle', { class : x.kind === 'gain' ? 'dot-gain' : 'dot-regression', cx : X(x.time), cy : YL(x.elo), r : 4.5 })));

        // Hover: nearest point within a few pixels, anywhere on the chart
        const targets = [];
        chain.forEach(x => { targets.push({ px : X(x.time), py : YL(x.elo), text : test_text(x), url : x.url }); targets.push({ px : X(x.time), py : YR(x.total), text : test_text(x), url : x.url }); });
        anchors.forEach(a => targets.push({ px : X(a.time), py : YR(a.y), text : anchor_text(a), url : a.url }));

        const ring = make('circle', { class : 'hover-ring', r : 9, cx : -99, cy : -99 });
        svg.append(ring);

        const overlay = make('rect', { class : 'hit', x : m.l, y : m.t, width : width - m.l - m.r, height : height - m.t - m.b });
        let current = null;
        const leave = () => { current = null; tip.hidden = true; ring.setAttribute('cx', -99); overlay.style.cursor = 'default'; };
        overlay.addEventListener('mousemove', ev => {
            const box = svg.getBoundingClientRect(), k = width / box.width;
            const mx = (ev.clientX - box.left) * k, my = (ev.clientY - box.top) * k;
            let best = null, bd = 18 * 18;
            targets.forEach(t => { const d = (t.px - mx) ** 2 + (t.py - my) ** 2; if (d < bd) { bd = d; best = t; } });
            if (!best) return leave();
            current = best;
            ring.setAttribute('cx', best.px); ring.setAttribute('cy', best.py);
            overlay.style.cursor = 'pointer';
            show_tip(best.text, best.px, best.py);
        });
        overlay.addEventListener('mouseleave', leave);
        overlay.addEventListener('click', () => { if (current) window.location.href = current.url; });
        svg.append(overlay);

        // Legend
        document.getElementById('elo-legend').innerHTML = [
            ['var(--elo-gain, #76D576)', 'Passed SPRT (gain)'],
            boxReg.checked ? ['var(--elo-regression, #60F0FF)', 'Passed non-regression'] : null,
            ['var(--elo-total, #E6E27A)', 'Running total, 95% error bars'],
            boxAnchor.checked ? ['var(--elo-anchor, #FF9F5A)', 'Progression test (fixed games)'] : null,
        ].filter(Boolean).map(([c, t]) => `<span><i style="background:${c}"></i>${t}</span>`).join('');
    }

    // # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # #

    fill_controls();
    [selEngine, selTC, boxReg, boxAnchor].forEach(el => el.addEventListener('change', draw));

    let frame = null;
    window.addEventListener('resize', () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(draw); });

    draw();

})();
