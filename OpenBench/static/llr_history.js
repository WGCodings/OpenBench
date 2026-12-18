// LLR over games played, for an SPRT. Pure SVG; data comes from the page as JSON.

(() => {

    const holder = document.getElementById('llr-chart-wrap');
    const source = document.getElementById('llr-data');
    if (!holder || !source) return;

    const NS   = 'http://www.w3.org/2000/svg';
    const data = JSON.parse(source.textContent);
    const svg  = document.getElementById('llr-chart');
    const tip  = document.getElementById('llr-tooltip');

    const make = (tag, attrs={}, text) => {
        const node = document.createElementNS(NS, tag);
        for (const k in attrs) node.setAttribute(k, attrs[k]);
        if (text !== undefined) node.textContent = text;
        return node;
    };

    function draw() {

        const width = Math.max(260, holder.clientWidth), height = 240;
        const m = { l : 44, r : 12, t : 10, b : 28 };
        svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
        svg.replaceChildren();

        const pts   = data.points;
        const games = Math.max(1, pts[pts.length - 1].games);
        const reach = Math.max(Math.abs(data.lower), Math.abs(data.upper), ...pts.map(p => Math.abs(p.llr))) * 1.12;

        const X = g => m.l + (width - m.l - m.r) * g / games;
        const Y = v => m.t + (height - m.t - m.b) * (reach - v) / (2 * reach);

        // Decision boundaries, and zero
        [[data.upper, 'llr-upper', 'accept'], [0, 'llr-zero', ''], [data.lower, 'llr-lower', 'reject']].forEach(([v, cls, label]) => {
            svg.append(make('line', { class : cls, x1 : m.l, x2 : width - m.r, y1 : Y(v), y2 : Y(v) }));
            svg.append(make('text', { class : 'llr-label', x : m.l - 6, y : Y(v) + 4, 'text-anchor' : 'end' }, v.toFixed(2)));
        });

        // X axis ticks
        for (let i = 0; i <= 4; i++) {
            const g = games * i / 4;
            svg.append(make('text', { class : 'llr-label', x : X(g), y : height - 8, 'text-anchor' : i === 0 ? 'start' : i === 4 ? 'end' : 'middle' },
                g >= 1000 ? (g / 1000).toFixed(g >= 10000 ? 0 : 1) + 'k' : Math.round(g)));
        }

        svg.append(make('polyline', { class : 'llr-line', points : pts.map(p => `${X(p.games)},${Y(p.llr)}`).join(' ') }));

        const last = pts[pts.length - 1];
        svg.append(make('circle', { class : 'llr-now', cx : X(last.games), cy : Y(last.llr), r : 4 }));

        // Nearest sample under the pointer
        const cross = make('line', { class : 'llr-cross', y1 : m.t, y2 : height - m.b, visibility : 'hidden' });
        svg.append(cross);

        svg.onmousemove = ev => {
            const box = svg.getBoundingClientRect();
            const px  = (ev.clientX - box.left) * width / box.width;
            let best = pts[0];
            pts.forEach(p => { if (Math.abs(X(p.games) - px) < Math.abs(X(best.games) - px)) best = p; });
            cross.setAttribute('x1', X(best.games)); cross.setAttribute('x2', X(best.games));
            cross.setAttribute('visibility', 'visible');
            tip.textContent = `${best.games.toLocaleString()} games\nLLR ${best.llr.toFixed(2)}`;
            tip.hidden = false;
            const left = X(best.games) * box.width / width + 12;
            tip.style.left = Math.min(left, box.width - tip.offsetWidth - 4) + 'px';
            tip.style.top  = '8px';
        };

        svg.onmouseleave = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); };
    }

    let frame = null;
    window.addEventListener('resize', () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(draw); });
    draw();

})();
