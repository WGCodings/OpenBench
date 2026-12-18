// Elo gains chart. Every point is a fixed-game progression test: the Elo of a version
// measured against an older reference version. Pure SVG, no libraries.

(() => {

    const NS   = 'http://www.w3.org/2000/svg';
    const raw  = JSON.parse(document.getElementById('elo-data').textContent);
    const data = raw.progress, sprts = raw.sprts;

    const selEngine = document.getElementById('elo-engine');
    const selTC     = document.getElementById('elo-tc');
    const selBase   = document.getElementById('elo-base');
    const boxLines  = document.getElementById('elo-lines');
    const boxRegr   = document.getElementById('elo-regression');
    const rngFrom   = document.getElementById('elo-from');
    const rngTo     = document.getElementById('elo-to');
    const rngFill   = document.getElementById('elo-range-fill');

    const PALETTE = ['#76D576', '#60F0FF', '#FF9F5A', '#E6E27A', '#C792EA', '#FF7A9C', '#9AA9FF', '#B8E986'];
    const DAY     = 86400;
    const SPRT_COLOURS = { gain : '#76D576', regression : '#60F0FF' };

    const fmt  = (x, d=2) => (x > 0 ? '+' : '') + x.toFixed(d);
    const esc  = t => String(t).replace(/[&<>"]/g, c => ({ '&' : '&amp;', '<' : '&lt;', '>' : '&gt;', '"' : '&quot;' }[c]));
    const make = (tag, attrs={}, text) => {
        const node = document.createElementNS(NS, tag);
        for (const k in attrs) node.setAttribute(k, attrs[k]);
        if (text !== undefined) node.textContent = text;
        return node;
    };
    const day = t => new Date(t * 1000).toLocaleDateString(undefined, { day : 'numeric', month : 'short', year : 'numeric' });

    // # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # #
    //  Controls
    // # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # #

    // Colour per reference version, stable however the filters change
    const colours = {};
    [...new Set(data.map(x => x.base_name))].sort().forEach((b, i) => colours[b] = PALETTE[i % PALETTE.length]);

    const all_rows     = data.concat(sprts);
    const match        = x => x.engine === selEngine.value && (!selTC.value || x.tc === selTC.value);
    const by_engine_tc = () => data.filter(match);

    function fill_select(sel, options, keep) {
        sel.innerHTML = options.map(([v, label]) => `<option value="${esc(v)}">${esc(label)}</option>`).join('');
        if (options.some(([v]) => v === keep)) sel.value = keep;
    }

    function count(rows, key) {
        const out = {};
        rows.forEach(x => out[x[key]] = (out[x[key]] || 0) + 1);
        return out;
    }

    function fill_engines() {
        const c = count(all_rows, 'engine');
        const engines = Object.keys(c).sort((a, b) => c[b] - c[a] || a.localeCompare(b));
        fill_select(selEngine, engines.map(e => [e, `${e} (${c[e]})`]));
    }

    function fill_tcs() {
        const rows = all_rows.filter(x => x.engine === selEngine.value), c = count(rows, 'tc');
        const tcs  = Object.keys(c).sort((a, b) => c[b] - c[a] || a.localeCompare(b));
        fill_select(selTC, [['', `All (${rows.length})`]].concat(tcs.map(t => [t, `${t} (${c[t]})`])), selTC.value);
    }

    // The user's explicit choice of reference; until then, the most used one
    let wanted = null;

    function fill_bases() {
        const c = count(by_engine_tc(), 'base_name');
        const bases = Object.keys(c).sort((a, b) => c[b] - c[a] || a.localeCompare(b));
        const keep  = wanted !== null && (wanted === '' || bases.includes(wanted)) ? wanted : (bases[0] || '');
        fill_select(selBase, [['', 'All versions']].concat(bases.map(b => [b, `${b} (${c[b]})`])), keep);
    }

    // Time range slider, spanning every test of the engine and time control
    let span = [0, 1];

    function reset_span() {
        const times = all_rows.filter(match).map(x => x.time);
        span = times.length ? [Math.min(...times), Math.max(...times)] : [0, 1];
        if (span[0] === span[1]) span = [span[0] - DAY, span[1] + DAY];
        rngFrom.value = 0; rngTo.value = 1000;
    }

    const range = () => {
        let a = +rngFrom.value, b = +rngTo.value;
        if (a > b) [a, b] = [b, a];
        return [span[0] + (span[1] - span[0]) * a / 1000, span[0] + (span[1] - span[0]) * b / 1000];
    };

    function update_slider_label() {
        const [a, b] = range();
        const lo = Math.min(+rngFrom.value, +rngTo.value), hi = Math.max(+rngFrom.value, +rngTo.value);
        document.getElementById('elo-range-from').textContent = day(lo === 0 ? span[0] : a);
        document.getElementById('elo-range-to').textContent   = day(hi === 1000 ? span[1] : b);
        rngFill.style.left  = (lo / 10) + '%';
        rngFill.style.width = ((hi - lo) / 10) + '%';
    }

    // # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # #
    //  Helpers
    // # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # #

    function nice_ticks(lo, hi, want) {
        const raw  = (hi - lo) / want;
        const mag  = Math.pow(10, Math.floor(Math.log10(raw)));
        const step = [1, 2, 5, 10].map(m => m * mag).find(s => s >= raw);
        const out  = [];
        for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Math.abs(v) < 1e-9 ? 0 : v);
        return out;
    }

    const test_text = x => [
        `${x.name}  (#${x.id})`,
        `vs ${x.base_name}`,
        `Elo: ${fmt(x.elo)} +- ${x.error.toFixed(2)}  (95%)`,
        ...(x.bounds ? [`SPRT bounds: [${x.bounds[0]}, ${x.bounds[1]}]${x.kind === 'regression' ? '  (non-regression)' : ''}`] : []),
        `Games: ${x.games.toLocaleString()}   TC: ${x.tc}`,
        day(x.time),
    ].join('\n');

    // # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # #
    //  One chart. rows : points, colour(x) : fill, lines : optional groups joined by a line,
    //  bars : draw error bars, ylabel : left axis title
    // # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # #

    function make_chart(suffix, height) {

        const svg   = document.getElementById('elo-chart' + suffix);
        const wrap  = document.getElementById('elo-chart' + suffix + '-wrap');
        const tip   = document.getElementById('elo-tooltip' + suffix);
        const empty = document.getElementById('elo-empty' + suffix);
        const key   = document.getElementById('elo-legend' + suffix);

        function show_tip(text, px, py) {
            const [title, ...rest] = text.split('\n');
            tip.innerHTML = `<b class="tip-title">${esc(title)}</b>${esc(rest.join('\n'))}`;
            tip.hidden = false;
            const w = wrap.clientWidth, tw = tip.offsetWidth, th = tip.offsetHeight;
            tip.style.left = Math.max(4, Math.min(w - tw - 4, px + 14 > w - tw ? px - tw - 14 : px + 14)) + 'px';
            tip.style.top  = Math.max(4, py - th - 10) + 'px';
        }

        return function render({ rows, colour, lines, bars, ylabel, legend, radius = 5 }) {

            const width = Math.max(320, wrap.clientWidth);
            const m = { l : 58, r : 34, t : 16, b : 44 };
            svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
            svg.style.height = height + 'px';
            svg.replaceChildren();
            tip.hidden = true;
            key.innerHTML = '';
            empty.hidden = rows.length > 0;
            if (!rows.length) return;

            const lo = x => x.elo - (bars ? x.error : 0), hi = x => x.elo + (bars ? x.error : 0);

            // Domains
            let xmin = Math.min(...rows.map(x => x.time)), xmax = Math.max(...rows.map(x => x.time));
            if (xmin === xmax) { xmin -= DAY; xmax += DAY; }
            const xpad = (xmax - xmin) * 0.03; xmin -= xpad; xmax += xpad;

            let ymin = Math.min(0, ...rows.map(lo)), ymax = Math.max(0, ...rows.map(hi));
            const ypad = (ymax - ymin) * 0.06 || 1; ymin -= ypad; ymax += ypad;

            const X = t => m.l + (t - xmin) / (xmax - xmin) * (width - m.l - m.r);
            const Y = v => height - m.b - (v - ymin) / (ymax - ymin) * (height - m.t - m.b);

            // Grid and left axis
            nice_ticks(ymin, ymax, 8).forEach(v => {
                svg.append(make('line', { class : v === 0 ? 'zero' : 'grid', x1 : m.l, x2 : width - m.r, y1 : Y(v), y2 : Y(v) }));
                svg.append(make('text', { class : 'axis-left', x : m.l - 8, y : Y(v) + 4, 'text-anchor' : 'end' }, v === 0 ? '0' : fmt(v, v % 1 ? 1 : 0)));
            });
            const mid = m.t + (height - m.t - m.b) / 2;
            svg.append(make('text', { class : 'axis-title-left', x : 14, y : mid, transform : `rotate(-90 14 ${mid})`, 'text-anchor' : 'middle' }, ylabel));

            // Time axis
            const long = (xmax - xmin) > 300 * DAY;
            for (let i = 0; i <= 6; i++) {
                const t = xmin + (xmax - xmin) * i / 6;
                const label = new Date(t * 1000).toLocaleDateString(undefined, long ? { month : 'short', year : '2-digit' } : { day : 'numeric', month : 'short' });
                svg.append(make('line', { class : 'grid', x1 : X(t), x2 : X(t), y1 : height - m.b, y2 : height - m.b + 5 }));
                svg.append(make('text', { x : X(t), y : height - m.b + 20, 'text-anchor' : 'middle' }, label));
            }

            // Lines per group, then error bars, then dots
            if (lines)
                Object.values(lines).forEach(g => {
                    if (g.length > 1)
                        svg.append(make('polyline', { class : 'series-line', stroke : colour(g[0]), points : g.map(x => `${X(x.time)},${Y(x.elo)}`).join(' ') }));
                });

            if (bars)
                rows.forEach(x => {
                    const px = X(x.time), c = colour(x);
                    svg.append(make('line', { class : 'bar', stroke : c, x1 : px, x2 : px, y1 : Y(lo(x)), y2 : Y(hi(x)) }));
                    svg.append(make('line', { class : 'bar', stroke : c, x1 : px - 3, x2 : px + 3, y1 : Y(lo(x)), y2 : Y(lo(x)) }));
                    svg.append(make('line', { class : 'bar', stroke : c, x1 : px - 3, x2 : px + 3, y1 : Y(hi(x)), y2 : Y(hi(x)) }));
                });

            rows.forEach(x => svg.append(make('circle', { class : 'dot', fill : colour(x), cx : X(x.time), cy : Y(x.elo), r : radius })));

            // Hover: nearest point within a few pixels, anywhere on the chart
            const targets = rows.map(x => ({ px : X(x.time), py : Y(x.elo), text : test_text(x), url : x.url }));
            const ring = make('circle', { class : 'hover-ring', r : radius + 4, cx : -99, cy : -99 });
            svg.append(ring);

            const overlay = make('rect', { class : 'hit', x : m.l, y : m.t, width : width - m.l - m.r, height : height - m.t - m.b });
            let current = null;
            const leave = () => { current = null; tip.hidden = true; ring.setAttribute('cx', -99); overlay.style.cursor = 'default'; };
            overlay.addEventListener('mousemove', ev => {
                const box = svg.getBoundingClientRect(), k = width / box.width;
                const mx = (ev.clientX - box.left) * k, my = (ev.clientY - box.top) * k;
                let best = null, bd = 20 * 20;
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

            key.innerHTML = legend.map(([c, t]) => `<span><i style="background:${c}"></i>${esc(t)}</span>`).join('');
        };
    }

    const render_progress = make_chart('', 520);
    const render_sprts    = make_chart('2', 420);

    // # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # #
    //  Drawing
    // # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # #

    function draw() {

        const [t0, t1] = range();
        update_slider_label();
        const in_time = x => x.time >= t0 && x.time <= t1;

        // Progression tests against one reference version
        const rows = by_engine_tc().filter(x => (!selBase.value || x.base_name === selBase.value) && in_time(x));
        const groups = {};
        rows.forEach(x => (groups[x.base_name] = groups[x.base_name] || []).push(x));
        const bases = Object.keys(groups).sort();

        render_progress({
            rows, bars : true, ylabel : 'Elo versus reference version',
            colour : x => colours[x.base_name],
            lines  : boxLines.checked ? groups : null,
            legend : bases.map(b => [colours[b], `vs ${b} (${groups[b].length})`]),
        });

        // Passed SPRTs, dots only
        const passed = sprts.filter(x => match(x) && in_time(x) && (boxRegr.checked || x.kind !== 'regression'));
        const n = k => passed.filter(x => x.kind === k).length;

        render_sprts({
            rows : passed, bars : false, ylabel : 'Elo of passed SPRT',
            colour : x => x.kind === 'gain' ? SPRT_COLOURS.gain : SPRT_COLOURS.regression,
            legend : [[SPRT_COLOURS.gain, `Passed gainer (${n('gain')})`]].concat(boxRegr.checked ? [[SPRT_COLOURS.regression, `Passed non-regression (${n('regression')})`]] : []),
        });
    }

    // # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # #

    fill_engines(); fill_tcs(); fill_bases(); reset_span();

    selEngine.addEventListener('change', () => { fill_tcs(); fill_bases(); reset_span(); draw(); });
    selTC.addEventListener('change',     () => { fill_bases(); reset_span(); draw(); });
    selBase.addEventListener('change', () => { wanted = selBase.value; draw(); });
    boxLines.addEventListener('change', draw);
    boxRegr.addEventListener('change', draw);
    rngFrom.addEventListener('input', draw);
    rngTo.addEventListener('input', draw);
    document.getElementById('elo-range-reset').addEventListener('click', () => { rngFrom.value = 0; rngTo.value = 1000; draw(); });

    let frame = null;
    window.addEventListener('resize', () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(draw); });

    draw();

})();
