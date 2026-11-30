// Case pictures as data, to tell which angle a setup shows a ZBLL case at.
//
// A ZBLL case can sit at any of four angles (a U turn apart). The case's
// picture (svg/top/*.svg, yellow top with the side stickers around it) fixes
// one of them. CasePicture reads the picture's stickers and works out the U
// turn that makes a setup look like the picture, turned to the angle you
// picked for the set on the ZBLL page.
//
//   CasePicture.load("svg/top/T-3-AsA.svg").then(function (pic) { ... })
//   CasePicture.turnToPicture(setup, pic, quarters)  → "", "U", "U2", "U'" or null
//
// Used by the case info window (setup shown like the picture) and the
// trainer (cases at the angles you chose). Needs virtualCube and CubeViews.

(function (window) {
    var cache = {};

    // The picture's stickers, or null if it isn't a ZBLL picture
    function load(img) {
        if (!img) return Promise.resolve(null);
        if (!cache[img]) {
            cache[img] = fetch(encodeURI(img))
                .then(function (r) { return r.ok ? r.text() : null; })
                .then(function (svg) { return svg ? parse(svg) : null; })
                .catch(function () { return null; });
        }
        return cache[img];
    }

    // Stickers in the picture: U (9, back row first), then each side's 3,
    // all read anticlockwise around the picture (F left→right, R front→back,
    // B right→left, L back→front)
    function parse(svg) {
        var polys = [], re = /<polygon fill='(#[0-9A-Fa-f]+)'[^>]*points='([^']+)'/g, m;
        while ((m = re.exec(svg))) {
            var pts = m[2].trim().split(/\s+/).map(function (p) { return p.split(",").map(Number); });
            var cx = 0, cy = 0;
            pts.forEach(function (p) { cx += p[0]; cy += p[1]; });
            polys.push({ fill: m[1].toUpperCase(), cx: cx / pts.length, cy: cy / pts.length });
        }
        var pick = function (test, sort) { return polys.filter(test).sort(sort).map(function (p) { return p.fill; }); };
        var pic = {
            U: pick(function (p) { return Math.abs(p.cx) < 0.55 && Math.abs(p.cy) < 0.55 && p.fill !== "#000000"; },
                function (a, b) { return Math.round((a.cy - b.cy) * 10) || a.cx - b.cx; }),
            F: pick(function (p) { return p.cy > 0.6; }, function (a, b) { return a.cx - b.cx; }),
            R: pick(function (p) { return p.cx > 0.6; }, function (a, b) { return b.cy - a.cy; }),
            B: pick(function (p) { return p.cy < -0.6; }, function (a, b) { return b.cx - a.cx; }),
            L: pick(function (p) { return p.cx < -0.6; }, function (a, b) { return a.cy - b.cy; }),
        };
        return pic.U.length === 9 && pic.F.length === 3 ? pic : null;
    }

    // The picture turned clockwise by quarter turns (as shown at your angle)
    function turn(pic, quarters) {
        for (var q = 0; q < ((quarters % 4) + 4) % 4; q++) {
            var u = [];
            for (var r = 0; r < 3; r++) for (var col = 0; col < 3; col++) u.push(pic.U[(2 - col) * 3 + r]);
            pic = { U: u, F: pic.R, R: pic.B, B: pic.L, L: pic.F };
        }
        return pic;
    }

    // Every way the picture's colours can sit on the cube's sides (the four
    // side colours go round in this order; which one is in front doesn't matter)
    var SIDE_COLOURS = ["#00D800", "#FFA100", "#0000F2", "#EE0000"];
    var SIDES = ["F", "R", "B", "L"];

    function looks(pic) {
        var out = {};
        for (var shift = 0; shift < 4; shift++) {
            var face = { "#FEFE00": "U" };
            SIDE_COLOURS.forEach(function (col, i) { face[col] = SIDES[(i + shift) % 4]; });
            var lab = function (col) { return face[col] || "?"; };
            out[pic.U.map(lab).join("") + "|" + SIDES.map(function (s) { return pic[s].map(lab).join(""); }).join("|")] = true;
        }
        return out;
    }

    // The same description for a cube: each sticker by the side whose centre it matches
    function cubeLook(cube) {
        var s = window.CubeViews.getStickers(cube);
        var centre = { U: s.U[4], F: s.F[4], R: s.R[4], B: s.B[4], L: s.L[4] };
        var lab = function (col) {
            for (var f in centre) if (centre[f] === col) return f;
            return "?";
        };
        return s.U.map(lab).join("") + "|" + SIDES.map(function (f) { return s[f].slice(0, 3).map(lab).join(""); }).join("|");
    }

    var TURNS = ["", "U", "U2", "U'"];
    var looksCache = {};

    // The U turn that makes setup look like the picture turned by quarters,
    // or null if no turn does (not a match, or the cube code isn't loaded)
    function turnToPicture(setup, pic, quarters) {
        if (!pic || !setup || !window.virtualCube || !window.CubeViews) return null;
        var q = ((quarters || 0) % 4 + 4) % 4;
        // The whole picture: every case in a subset has the same top
        var id = JSON.stringify(pic) + q;
        var want = looksCache[id] || (looksCache[id] = looks(turn(pic, q)));
        for (var i = 0; i < TURNS.length; i++) {
            try {
                if (want[cubeLook(window.virtualCube.makeCube(setup + (TURNS[i] ? " " + TURNS[i] : "")))]) return TURNS[i];
            } catch (e) { return null; }
        }
        return null;
    }

    // setup followed by a U turn of `quarters` (clockwise), merged into a
    // U turn the setup already ends with
    var AMOUNT = { "U": 1, "U2": 2, "U'": 3 };
    function addU(setup, quarters) {
        var tokens = String(setup || "").trim().split(/\s+/).filter(Boolean);
        var n = ((quarters % 4) + 4) % 4;
        while (tokens.length && AMOUNT[tokens[tokens.length - 1]] != null) {
            n = (n + AMOUNT[tokens.pop()]) % 4;
        }
        if (n) tokens.push(TURNS[n]);
        return tokens.join(" ");
    }

    window.CasePicture = {
        load: load,
        parse: parse,
        turn: turn,
        looks: looks,
        cubeLook: cubeLook,
        turnToPicture: turnToPicture,
        addU: addU,
    };
})(window);
