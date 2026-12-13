(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const all = selector => [...document.querySelectorAll(selector)];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const icons = {
    disk: '<ellipse cx="12" cy="12" rx="10" ry="6.4"/><path d="M3 10q9 7 18 0" stroke-dasharray="2 3"/>',
    cube: '<path d="M12 2 21 7v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>',
    orbit: '<circle cx="12" cy="12" r="7"/><path d="M5 9c-6 4-3 8 8 6 7-1 12-5 7-7m2-2-3 2 2 3"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
    book: '<path d="M12 6C10 4 6 3 2 4v15q6-1.5 10 1.5 4-3 10-1.5V4c-4-1-8 0-10 2v14"/>',
    pencil: '<path d="M4 16 16 4a3 3 0 0 1 4 4L8 20l-6 2Zm10-10 4 4"/>',
    arc: '<path d="M4 16C6 1 18 23 20 8"/><circle cx="4" cy="17" r="2"/><circle cx="20" cy="7" r="2"/>',
    loop: '<ellipse cx="12" cy="12" rx="9.5" ry="6.8" transform="rotate(-28 12 12)"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    plus: '<path d="M5 12h14M12 5v14"/>',
    minus: '<path d="M5 12h14"/>',
    expand: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
    shrink: '<path d="M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5"/>',
    crosscap: '<circle cx="12" cy="12" r="9"/><path d="m6 6 12 12m0-12L6 18"/>',
    restart: '<path d="M3 4v6h6M4 10a8.5 8.5 0 1 1 .4 6"/>',
    repeat: '<path d="m16 2 4 4-4 4M3 12v-2a4 4 0 0 1 4-4h13M8 22l-4-4 4-4m13-2v2a4 4 0 0 1-4 4H4"/>',
    play: '<path fill="currentColor" stroke="none" d="M6 4a1.4 1.4 0 0 1 2-1l13 8a1.2 1.2 0 0 1 0 2L8 21a1.4 1.4 0 0 1-2-1Z"/>',
    pause: '<path stroke-width="4.5" d="M8 5v14m8-14v14"/>',
    arrow: '<path d="M3 12h17m-6-6 6 6-6 6"/>',
    inspect: '<path d="M5 19 19 5M6 5h13v13"/>',
    close: '<path d="M6 6l12 12M6 18 18 6"/>',
    undo: '<path d="M4 10h10a6 6 0 0 1 0 12h-4M10 4l-6 6 6 6"/>'
  };
  function icon(name) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + icons[name] + '</svg>';
  }
  Object.assign(icons, {
    handle: '<ellipse cx="6" cy="12" rx="4.5" ry="6.5"/><ellipse cx="18" cy="12" rx="4.5" ry="6.5"/><path d="M6 5.5Q12 0 18 5.5M6 18.5q6 5.5 12 0M3 10l3-3 3 3m6 4 3 3 3-3"/>',
    tools: '<path d="m3 6 9-4 9 4-9 4-9-4Zm0 6 9 4 9-4M3 18l9 4 9-4"/>',
    move: '<path d="M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3m14 0 3-3-3-3"/>',
    puncture: '<circle fill="currentColor" cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="9" stroke-dasharray="2 4"/>',
    boundary: '<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="6.7" stroke-width="1.2"/>',
    folder: '<path d="M2 7V5a1 1 0 0 1 1-1h6l2 3h10a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1Zm0 3h20"/>',
    save: '<path d="M3 3h14l4 4v14H3ZM7 3v6h9V3m0 18v-8H8v8"/>',
    target: '<circle cx="12" cy="12" r="7.5"/><path d="M12 2v5m0 10v5M2 12h5m10 0h5"/><circle cx="12" cy="12" r="1.3"/>',
    swap: '<path d="M4 8h16l-4-4M20 16H4l4 4"/>',
    redo: '<path d="M20 9H10a6 6 0 0 0 0 12h4M14 3l6 6-6 6"/>',
    trash: '<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>'
  });
  all("[data-icon]").forEach(el => el.innerHTML = icon(el.dataset.icon));
  const D = CrosscapLab, S = Surface;
  const names = { U: "Crosscap transposition", T: "Dehn twist", Y: "Crosscap slide", H: "Puncture half twist", D: "Dehn twist around pair", A:"Meridian twist", B:"Longitude twist", R:"Boundary twist" };
  const seconds = 5, limit = D.limits.moves;
  const sub = (id, list) => id[0]==="h" ? Scene.handleNames(Array.isArray(list) ? list : features)[id]
    : id.replace(/[0-9]/g, i => "₀₁₂₃₄₅₆₇₈₉"[i]);
  // Deleting a handle may leave a gap in internal IDs. Number by pair
  // order, just as the renderer, path presets and homology basis do.
  const handleNumber = id => 1 + Math.floor(Object.keys(Scene.handleNames(features)).indexOf(id)/2);
  const handleOp = op => /^[AB]/.test(op);
  const symbol = move => move.op[0] + "<sub>" + (handleOp(move.op) ? handleNumber(move.pair[0]) :
    move.pair.map(id => /^[DR]/.test(move.op) ? (id==="outer"?"∂":id) : id.slice(1)).join(",")) + "</sub>" +
    (move.op.endsWith("-") ? "<sup>−1</sup>" : "");
  const typeFor = op => op[0] === "H" ? "puncture" : op[0] === "D" ? "feature" : handleOp(op) ? "handle" : "crosscap";
  const current = () => presets[kind][choices[kind]];
  const byType = (type, list = features) => list.filter(f => f.type === type);
  const targets = op => Surfaces.eligible(features, op).map(f => f.id);
  const countText = (n, noun) => n + " " + (n === 1 ? noun : noun === "boundary" ? "boundaries" : noun + "s");
  let features = D.base(), moves = [{ op: "U", pair: ["c1","c2"] }];
  let planar = false, separate = false, braid = null;
  let tightened = true, readable, stopAt, previousCaption;
  const duration = () => tightened ? readable.duration : plan.duration;
  const rawTime = () => tightened ? readable.toRaw(time) : time;
  const playTime = (raw,settled=true) => tightened ? readable.fromRaw(raw,settled) : raw;
  const space = () => planar && want3D && mode==="play";
  let want3D=false, capped=false, solid, camera={...Render3D.defaults}, orbitFast=false;
  let playback=[], reduced=false, eachOverride=null, spaced=false;
  // Keep just one path's worth of accepted slides while editing the word.
  const slides = new Map();
  const isClosed=()=>space() && capped;
  const saved = new Map();
  const library = { arc: [], curve: [] }, choices = { arc: 0, curve: 0 };
  let presets, kind = "arc", selected = 0, plan, ghost, source, lastStep, frame, lastGood;
  let playing = false, time = 0, loop = false, then, request;
  let mode = "play", pieces = [], history = [], picked = [];
  let zoom = 1, tx = 0, ty = 0, drag;
  let staged, tool, objectId, edits, undos, draggedTool;
  const stationary = (list, lines = []) => ({ features: list, state: S.frame([]), patch: null, step: null, lines });
  const active = () => moves[selected];
  function formatTime(t) {
    const s = Math.floor(t * seconds + 1e-7);
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  }
  function notice(message = "") {
    $("notice").hidden = !message;
    $("notice").textContent = message;
  }
  function header(list) {
    const caps = byType("crosscap", list).length, handles = byType("handle", list).length/2;
    const g = caps ? caps + 2*handles : handles, n = byType("puncture", list).length;
    const b = isClosed()?0:byType("boundary", list).length + 1;
    const title = isClosed() ? [n?"Punctured sphere":"Sphere",n?"Punctured torus":"Torus"][g] || "Genus "+g+" surface"
      : handles ? handles===1 && b===1 && !n ? "One-holed torus" : "Orientable surface"
      : g === 2 && b === 1 && !n ? "One-holed Klein bottle"
      : g === 1 && b === 1 && !n ? "Möbius band"
      : g ? "Nonorientable surface" : n ? "Punctured disk" : b > 1 ? "Disk with holes" : "Disk";
    $("surfaceName").textContent = title;
    $("details").innerHTML = "<em>" + (caps ? "N" : "S") + "<sub>" + g + "," + b + "</sub></em>" +
      "<span>Genus " + g + "</span><span>" + countText(b, "boundary") + "</span>" +
      (n ? "<span>" + countText(n, "puncture") + "</span>" : "");
    $("scene").setAttribute("aria-label", "Disk with " + (handles ? countText(handles,"handle") : countText(caps,"crosscap")) + ", " + countText(b,"boundary") + " and " + countText(n,"puncture"));
    $("capKey").hidden = !caps;
    $("handleKey").hidden = !handles;
    $("boundaryKey").hidden = b < 2;
    $("capNote").hidden=$("capMath").hidden=!isClosed();
    $("classification").hidden=!braid || isClosed();
    $("pointKey").hidden = !n;
  }
  function reloadPaths(prefer, previous = {}) {
    presets = Paths.presets(features);
    for (const k of ["arc", "curve"]) {
      presets[k].push(...library[k].filter(item => !Pen.validate(k, item.pieces, features)));
      const item = previous[k] || prefer;
      choices[k] = Math.max(0, presets[k].findIndex(p => p === item || p.name === item?.name));
    }
    choose();
  }
  function snapshot() {
    return {features, moves, time:rawTime(), displayTime:time, tightened, each:$("eachMove").checked,
      kind, paths: {arc: presets.arc[choices.arc], curve: presets.curve[choices.curve]}};
  }
  function setModel(next) {
    planar = next;
    all("[data-planar]").forEach(b => b.setAttribute("aria-pressed", String(planar) === b.dataset.planar));
    document.querySelector('[data-tool="crosscap"]').hidden = planar;
    document.querySelector('[data-tool="handle"]').hidden = !planar;
    for (const id of ["torus","double","handleHint"]) $(id).hidden = !planar;
    $("classic").hidden = planar;
    $("mixed").hidden = planar;
    $("three").hidden = !planar;
    $("planarTools").hidden = !planar;
    $("editor").classList.toggle("planar", planar);
    showProjection();
    document.querySelector("aside").scrollTop = 0;
  }
  for (const button of all("[data-planar]")) button.onclick = () => {
    const next = button.dataset.planar === "true";
    if (mode !== "play" || planar === next) return;
    pause();
    const activeView = snapshot();
    saved.set(planar, activeView);
    const target = separate && saved.has(next) ? saved.get(next) : Surfaces.switchTo(next, activeView, saved.get(next));
    separate ||= !!target.separate;
    setModel(next);
    ({features, moves, kind} = target);
    reloadPaths(null, target.paths);
    seek(target.time && target.tightened===tightened && target.each===$("eachMove").checked
      ? target.displayTime : playTime(target.time));
    if (separate) notice("The two layouts are independent because the saved features would overlap.");
    else if (!planar && !byType("crosscap").length) notice("Add a crosscap in Edit surface to make this disk nonorientable.");
  };
  function choose() {
    slides.clear();
    const list = presets[kind];
    $("preset").replaceChildren(...list.map((item, i) => new Option(item.name, String(i))));
    $("preset").value = choices[kind];
    const path = current();
    const prepared = S.subdivide(path.pieces);
    source = prepared.map(line => line.map(q => q.p));
    ghost = Scene.data(source);
    const bounds = { l: Infinity, t: Infinity, r: -Infinity, b: -Infinity };
    for (const piece of prepared) for (const q of piece) {
      const p = Scene.project(q.p);
      bounds.l = Math.min(p.x, bounds.l); bounds.t = Math.min(p.y, bounds.t);
      bounds.r = Math.max(p.x, bounds.r); bounds.b = Math.max(p.y, bounds.b);
    }
    const width = Math.max(bounds.r - bounds.l, (bounds.b - bounds.t) * 1.6, 10) * 1.15;
    const box = [(bounds.l + bounds.r - width) / 2, (bounds.t + bounds.b - width * 0.7) / 2, width, width * 0.7];
    $("mini").innerHTML = '<svg viewBox="' + box.join(" ") + '" fill="none" stroke="#ed5028" stroke-linecap="round" stroke-width="' + width * 0.055 + '"><path d="' + ghost + '"/></svg>';
    $("pathLabel").textContent = kind === "arc" ? "Arc" : "Curve";
    all("[data-kind]").forEach(b => b.setAttribute("aria-pressed", b.dataset.kind === kind));
    configure(0);
  }
  function setTrack() {
    const total=duration();
    const starts=tightened ? readable.starts : plan.steps.map((_,i)=>i);
    const phases=tightened ? readable.phases.filter(p=>p.tightening) : [];
    $("ticks").innerHTML=starts.slice(1).map(t=>'<b style="left:'+100*t/total+'%"></b>').join("") +
      phases.map(p=>'<i class="slide" style="left:'+100*p.start/total+'%;width:'+100*(p.end-p.start)/total+'%"></i>').join("");
    $("progress").max=Math.max(1,Math.round(total*1000));
    $("asMapped").setAttribute("aria-pressed",!tightened);
    $("tight").setAttribute("aria-pressed",tightened);
    $("eachMove").disabled=!tightened;
    $("eachRow").hidden=playback.length<2;
    $("replayTight").hidden=!phases.length;
  }
  function configure(index) {
    pause();
    selected = index;
    const result=moves.length<2 ? {moves,rules:[]} : Words.reduce(features,moves);
    reduced=!!result.rules.length && $("reduce").checked;
    playback=reduced ? result.moves : moves;
    $("relations").hidden=moves.length<2;
    $("reduction").textContent=!result.rules.length ? "No shorter word found." :
      (reduced?"Reduced ":"Can reduce ")+moves.length+" → "+result.moves.length+" moves · "+result.rules.join(" · ");
    $("identityReason").textContent=result.rules.includes("Lantern relation")
      ? "The lantern relation cancels all "+moves.length+" moves."
      : "All "+moves.length+" moves cancel. The input path stays fixed.";
    $("shortWord").hidden=!result.rules.length;
    $("shortWord").innerHTML=result.moves.length ? result.moves.map(m=>"<em>"+symbol(m)+"</em>").join(" → ") : "Identity";
    // The engine already combines consecutive powers in a single chart.
    // Feed tightened paths forward by default when long words change charts.
    const chartId=m=>(/^[ABR]/.test(m.op)?m.op[0]:"")+m.pair.slice().sort().join(",");
    $("eachMove").checked=eachOverride ?? (playback.length>=4 && new Set(playback.map(chartId)).size>1);
    plan = D.compile(features, playback, { kind, pieces: current().pieces });
    readable = Timeline.create(plan,features,playback,kind,{onlyEnd:!$("eachMove").checked,slides});
    $("word").innerHTML = moves.map((move, i) => {
      const remove = moves.length > 1 ? '<button class="remove" data-remove="' + i + '" aria-label="Remove step ' +
        (i + 1) + '"><i>' + icon("close") + '</i></button>' : "";
      return '<div class="token"><button data-edit="' + i + '" aria-label="Edit step ' + (i + 1) + ', ' + names[move.op[0]] +
        ' ' + move.pair.join(" then ") + (move.op.endsWith("-") ? ' inverse' : '') + '"><em>' + symbol(move) + '</em></button>' + remove + '</div>';
    }).join('<i>' + icon("arrow") + '</i>');
    $("add").disabled = moves.length >= limit;
    $("add").title = moves.length >= limit ? "Maximum of "+limit+" steps" : "Append a copy of the selected step";
    setTrack();
    $("noPair").hidden = !!moves.length;
    $("noPair").textContent = planar
      ? "Add a handle, two punctures or an inner boundary in Edit surface."
      : "Choose Edit surface to place two crosscaps, two punctures or a pair of inner features.";
    for (const id of ["targets","sequence"]) $(id).hidden = !moves.length;
    $("transport").hidden=!playback.length;
    $("identity").hidden=!moves.length || !!playback.length;
    $("inverse").closest("label").hidden = !moves.length;
    all("[data-op]").forEach(b => {
      if(b.dataset.op==="R") {
        b.hidden=!byType("boundary").length && features.length<2 && !moves.some(m=>m.op[0]==="R");
        return;
      }
      b.disabled = targets(b.dataset.op).length < 2;
      b.hidden = typeFor(b.dataset.op) === "crosscap" ? planar :
        handleOp(b.dataset.op) ? !planar || b.disabled : b.disabled && (!planar || byType("handle").length>0 || byType("boundary").length>0);
    });
    braid = planar ? ThreeBraid.classify(features, moves) : null;
    $("classification").hidden = !braid;
    $("tryBraid").hidden = !!braid || !!byType("handle").length;
    $("compare").hidden = !playback.length;
    $("braidType").textContent = braid?.type || "";
    $("support").disabled = !playback.length;
    lastStep = undefined;
    header(features);
    highlight();
    seek(reduced ? 0 : playTime(Math.max(0,plan.steps.findIndex(s => s.index === index))));
  }
  function highlight() {
    const move = active();
    $("inverse").checked = !!move?.op.endsWith("-");
    all("[data-op]").forEach(b => b.setAttribute("aria-pressed", move?.op[0] === b.dataset.op));
    all(".token").forEach((el, i) => {
      el.classList.toggle("selected", i === selected);
      el.firstElementChild.setAttribute("aria-pressed", i === selected);
    });
    if (!move) return;
    const isRim=move.op[0]==="R";
    $("rimSelect").hidden=!isRim;
    for(const id of ["pick","second","swap"]) $(id).hidden=isRim;
    $("pick").lastChild.textContent = handleOp(move.op) ? "Pick handle" : "Pick pair";
    $("second").disabled = handleOp(move.op);
    $("swap").disabled = move.op[0] === "B";
    for (const [i,id] of ["first","second"].entries()) {
      $(id).replaceChildren(...targets(move.op).map(item => new Option(item==="outer"?"Outer rim":sub(item), item)));
      $(id).value = move.pair[i];
    }
  }
  function caption(step) {
    const move = playback[step.index], count = playback.length > 1 ? (step.index + 1) + ". " : "";
    $("opSymbol").innerHTML = symbol(move);
    $("opName").textContent = count + names[move.op[0]];
    const exchange = step.sign === 1 ? "counterclockwise" : "clockwise";
    if (handleOp(move.op)) {
      const about=space() ? " along the "+(move.op[0]==="A"?"meridian":"longitude")+" of "+sub(move.pair[0]).slice(0,-1) :
        move.op[0]==="A" ? " around " + sub(move.pair[0]) : " along the loop joining the paired rims";
      $("description").textContent=(move.op.endsWith("-") ? "Inverse twist" : "Twist") + about + ".";
    } else if (move.op[0] === "R") {
      $("description").textContent="Twist "+exchange+" around "+(move.pair[0]==="outer"?"the outer rim":sub(move.pair[0]))+".";
    } else if (move.op[0] === "D") {
      $("description").textContent = "Twist " + exchange + " around " + move.pair.map(sub).join(" and ") + ".";
    } else if (move.op[0] === "Y") {
      const first = plan.steps.indexOf(step) === plan.steps.findIndex(s => s.index === step.index);
      $("description").textContent = (first ? "1 of 2 · " : "2 of 2 · ") + (step.type === "T"
        ? (move.op.endsWith("-") ? "Undo the twist along α" : "Twist along α")
        : "Exchange the crosscaps " + exchange);
    } else {
      $("description").textContent = step.type === "T"
        ? (move.op.endsWith("-") ? "Cut along α, twist back and reglue." : "Cut along α, twist once and reglue.")
        : "Exchange the " + typeFor(move.op) + "s " + exchange + ".";
    }
  }
  function options() {
    // Let densely wound copies remain individually visible when zooming.
    // Length is measured without the jumps across identified rims.
    const inkScale = mode==="play" && frame?.lines && playback.length>=4
      ? clamp(Math.sqrt(20/Math.max(1,Tighten.length(frame.lines))),.23,1) : 1;
    return { kind, ghost, drawing: mode === "draw", editing: mode === "edit" || mode === "pick",
      labels: $("labels").checked, mesh: $("mesh").checked, original: $("original").checked && time > 0,
      support: $("support").checked,
      tidy: !!frame?.tidy, inkScale,
      highlight: mode === "pick" ? picked : mode === "edit" && objectId ? [objectId] : [] };
  }
  function paint(f) {
    if (!space()) return Scene.renderDisk(f, options());
    try {
      solid ??= Render3D.create($("surface3d"));
      const warnings = solid.draw(features,f,{...options(),source,xray:$("xray").checked,closed:isClosed()},camera,orbitFast);
      $("spaceWarning").textContent=(warnings||[]).join(" ");
      $("spaceWarning").hidden=!warnings?.length;
    } catch (e) {
      want3D=false;showProjection();
      notice("3D view unavailable for this layout. " + e.message);
      Scene.renderDisk(f,options());
    }
  }
  function render() {
    if (mode === "edit") return paint(stationary(staged));
    if (mode === "draw" || mode === "pick") return paint(stationary(features, mode === "pick" ? source : []));
    const clock=tightened ? readable : plan;
    try {
      frame = plan.duration ? clock.frame(time,{preview:playing})
        : stationary(features, source);
      lastGood={clock,time,frame};
    } catch (e) {
      pause();
      if(lastGood?.clock===clock) {
        ({time,frame}=lastGood);
      } else {
        time = 0;
        frame = { ...stationary(features, source), step: plan.steps[0] };
      }
      notice(e.message+" Showing "+formatTime(time)+".");
    }
    $("spread").hidden=!frame.spaced || playing;
    spaced=spaced && !$("spread").hidden;
    $("spread").setAttribute("aria-pressed",spaced);
    $("spread").textContent=spaced?"Show animated path":"Space strands";
    if(spaced) frame={...frame,...frame.spaced,tidy:true};
    const step = frame.step || plan.steps.at(-1);
    if (step && step !== lastStep) {
      if(!reduced) selected = step.index;
      highlight();
      lastStep = step;
    }
    const relaxing=!!frame.tightening;
    if (step!==previousCaption?.step || previousCaption?.space!==space() || previousCaption?.relaxing!==relaxing ||
        spaced!==previousCaption?.spaced) {
      previousCaption={step,space:space(),relaxing,spaced};
      if (step) caption(step);
      $("transport").classList.toggle("relaxing",relaxing);
      $("measure").classList.toggle("relaxing",relaxing);
      if (relaxing) {
        $("opName").textContent="Tightening the "+kind;
        $("description").textContent="Sliding to a shorter representative.";
      }
      if(spaced) $("description").textContent="Static layout with the same crossings.";
    }
    $("measure").textContent = relaxing ? "Tightening · "+Math.round(frame.progress*100)+"%"
      : frame.state.cut ? "Temporary cut" : !tightened || !time ? ""
      : frame.shorter ? (frame.shorter < .005 ? "<1" : Math.round(100*frame.shorter)) + "% shorter in the disk"
      : frame.spaced ? "Static layout available" : frame.rejected ? "Slide unavailable" : frame.limited ? "Sampling limit"
      : time===duration() ? "Mapped path kept" : "";
    paint(frame);
    $("originalKey").hidden = !$("original").checked || !playback.length;
    $("progress").value = Math.round(time * 1000);
    $("progress").style.setProperty("--progress", time / (duration() || 1) * 100 + "%");
    $("time").textContent = formatTime(time) + " / " + formatTime(duration());
    $("progress").setAttribute("aria-valuetext", $("time").textContent+(relaxing?", tightening":""));
  }
  function player() {
    $("play").firstElementChild.innerHTML = icon(playing ? "pause" : "play");
    $("play").title = (playing ? "Pause" : "Play") + " (Space)";
    $("play").setAttribute("aria-label", playing ? "Pause" : "Play");
  }
  function pause() {
    playing = false; stopAt=undefined; cancelAnimationFrame(request); player();
  }
  function seek(t) {
    pause(); notice();
    spaced=false;
    time = clamp(t, 0, duration());
    render();
  }
  function animate(now) {
    time += Math.min(150, now - then) * Number($("speed").value) / (1000 * seconds);
    then = now;
    if(stopAt!==undefined && time>=stopAt) return seek(stopAt);
    if (time >= duration()) {
      if (loop) time %= duration();
      else return seek(duration());
    }
    render();
    if (playing) request = requestAnimationFrame(animate);
  }
  function togglePlay() {
    if (!playback.length || mode !== "play") return;
    if (playing) { pause(); render(); return; }
    if (time === duration()) time = 0;
    playing = true;
    notice();
    then = performance.now();
    player();
    request = requestAnimationFrame(animate);
  }
  $("play").onclick = togglePlay;
  $("spread").onclick=()=>{ spaced=!spaced; render(); };
  function replay(phase) {
    if(!phase) return;
    seek(phase.start);
    togglePlay();
    stopAt=phase.end;
  }
  $("replayTight").onclick=()=>{
    const slides=readable.phases.filter(p=>p.tightening);
    replay(slides.find(p=>p.step.index>=selected) || slides.at(-1));
  };
  $("eachMove").onchange=()=>{
    const t=rawTime();
    eachOverride=$("eachMove").checked;
    readable=Timeline.create(plan,features,playback,kind,{onlyEnd:!eachOverride,slides});
    setTrack();
    seek(playTime(t));
  };
  for (const id of ["asMapped","tight"]) $(id).onclick = () => {
    if(tightened===(id==="tight")) return;
    const t=rawTime();
    tightened = id==="tight";
    setTrack();
    time=playTime(t,false);
    stopAt=undefined;
    if (tightened && !playing) {
      const phase=readable.phases.find(p=>p.tightening && p.start===time);
      if(phase) return replay(phase);
    }
    render();
  };
  $("progress").oninput = () => seek(Number($("progress").value) / 1000);
  $("restart").onclick = () => seek(0);
  $("repeat").onclick = () => {
    loop = !loop;
    $("repeat").setAttribute("aria-pressed", loop);
  };
  $("speed").onchange = () => $("speedValue").textContent = $("speed").value + "×";
  $("preset").onchange = () => { choices[kind] = Number($("preset").value); choose(); };
  $("reduce").onchange=()=>configure(selected);
  $("playOriginal").onclick=()=>{
    $("reduce").checked=false;
    configure(0);
    togglePlay();
  };
  all("[data-kind]").forEach(b => b.onclick = () => { kind = b.dataset.kind; choose(); });
  all("[data-op]").forEach(b => b.onclick = () => {
    const op = b.dataset.op;
    if (!active()) {
      moves.push({ op, pair: Surfaces.pairFor(features,op) });
      return configure(0);
    }
    const move = active();
    if (move.pair.length!==(op==="R"?1:2) || !move.pair.every(id => targets(op).includes(id))) move.pair = Surfaces.pairFor(features,op);
    move.op = op + ($("inverse").checked ? "-" : "");
    configure(selected);
  });
  $("inverse").onchange = () => {
    active().op = active().op[0] + ($("inverse").checked ? "-" : "");
    configure(selected);
  };
  $("add").onclick = () => {
    moves.push({ op: active().op, pair: active().pair.slice() });
    configure(moves.length - 1);
  };
  $("word").onclick = event => {
    const b = event.target.closest("button");
    if (!b) return;
    if (b.dataset.remove !== undefined) {
      const index = Number(b.dataset.remove);
      moves.splice(index, 1);
      configure(Math.min(index, moves.length - 1));
    } else {
      selected=Number(b.dataset.edit);
      highlight();
      if(!reduced) seek(playTime(plan.steps.findIndex(s=>s.index===selected)));
    }
  };
  for (const id of ["mesh", "labels", "original","support"]) $(id).onchange = render;
  // Keep the disk camera independent of the 3D orbit. Editing, picking and
  // drawing use disk coordinates, then return to the same spatial view.
  const canvas=$("surface3d"), contacts=new Map();
  let redraw, refine;
  function showProjection() {
    const on=space();
    $("dimension").hidden=!planar || mode!=="play";
    $("spaceView").setAttribute("aria-pressed",on&&!capped);
    $("closedView").setAttribute("aria-pressed",on&&capped);
    $("diskView").setAttribute("aria-pressed",!on);
    $("scene").toggleAttribute("hidden",on);
    canvas.hidden=!on;
    $("orbitHint").hidden=$("xrayRow").hidden=!on;
    $("spaceWarning").hidden=true;
    $("export").querySelector("span").textContent=on?"Export 3D view (PNG)":"Export SVG";
    $("viewport").classList.toggle("zoomed",!on&&zoom>1);
    contacts.clear(); orbitFast=false;
    scaleReadout(on?camera.zoom:zoom);
    header(features);
  }
  for(const id of ["diskView","spaceView","closedView"]) $(id).onclick=()=>{
    want3D=id!=="diskView";
    capped=id==="closedView";
    showProjection();
    render();
  };
  $("xray").onchange=()=>paint(frame);
  function repaintCamera(fast=false) {
    if(!space()) return;
    orbitFast=fast;
    cancelAnimationFrame(redraw);
    redraw=requestAnimationFrame(()=>{ if(space() && frame) paint(frame); });
    clearTimeout(refine);
    if(fast) refine=setTimeout(()=>repaintCamera(),140);
  }
  const resize3D=new ResizeObserver(()=>repaintCamera());
  resize3D.observe(canvas);
  function scaleReadout(z) {
    $("scale").textContent = Math.round(z * 100) + "%";
    $("out").disabled = z <= 0.6;
    $("in").disabled = z >= 3;
  }
  function scaleCamera(z,fast=false) {
    camera.zoom=clamp(Math.round(z*100)/100,.6,3);
    scaleReadout(camera.zoom);repaintCamera(fast);
  }
  function resetCamera() {
    camera={...Render3D.defaults};
    scaleCamera(1);
  }
  function orbit(dx,dy) {
    camera.yaw=(camera.yaw+dx)%(2*Math.PI);
    camera.elevation=clamp(camera.elevation+dy,-Math.PI/2,Math.PI/2);
    repaintCamera(true);
  }
  canvas.onpointerdown=e=>{
    if(e.button!==0 && e.button!==1 || contacts.size>=2) return;
    canvas.setPointerCapture(e.pointerId);
    contacts.set(e.pointerId,{x:e.clientX,y:e.clientY,pan:e.shiftKey || e.button===1});
  };
  canvas.onpointermove=e=>{
    const old=contacts.get(e.pointerId);
    if(!old) return;
    const dx=e.clientX-old.x,dy=e.clientY-old.y;
    if(contacts.size===2) {
      const other=Array.from(contacts.values()).find(p=>p!==old);
      const initial=Math.hypot(old.x-other.x,old.y-other.y);
      if(initial>5) scaleCamera(camera.zoom*Math.hypot(e.clientX-other.x,e.clientY-other.y)/initial,true);
    } else if(old.pan) {
      camera.panX=clamp(camera.panX+dx/canvas.clientWidth,-.8,.8);
      camera.panY=clamp(camera.panY+dy/canvas.clientHeight,-.8,.8);
      repaintCamera(true);
    } else orbit(dx*.009,dy*.008);
    old.x=e.clientX;old.y=e.clientY;
  };
  canvas.onlostpointercapture=e=>{contacts.delete(e.pointerId);repaintCamera();};
  canvas.onwheel=e=>{
    if(e.ctrlKey) return;
    e.preventDefault();
    scaleCamera(camera.zoom*Math.exp(-clamp(e.deltaY,-120,120)*.0016),true);
  };
  canvas.onkeydown=e=>{
    if (e.key==="Home") resetCamera();
    else if (e.key==="+" || e.key==="=") scaleCamera(camera.zoom+.2);
    else if (e.key==="-") scaleCamera(camera.zoom-.2);
    else if (e.key.startsWith("Arrow"))
      orbit(.15*((e.key==="ArrowRight")-(e.key==="ArrowLeft")),.12*((e.key==="ArrowDown")-(e.key==="ArrowUp")));
    else return;
    e.preventDefault();
  };
  function view(z, x = tx, y = ty) {
    zoom = clamp(Math.round(z * 100) / 100, 0.6, 3);
    const bound = Math.max(0, zoom - 1);
    tx = clamp(x, -500 * bound, 500 * bound);
    ty = clamp(y, -270 * bound, 270 * bound);
    $("camera").setAttribute("transform", "translate(" + tx + " " + ty + ") scale(" + zoom + ")");
    if(!space()) scaleReadout(zoom);
    $("viewport").classList.toggle("zoomed", !space() && zoom > 1);
  }
  $("in").onclick = () => space()?scaleCamera(camera.zoom+.2):view(zoom + 0.2);
  $("out").onclick = () => space()?scaleCamera(camera.zoom-.2):view(zoom - 0.2);
  $("scale").onclick = () => space()?resetCamera():view(1);
  $("focus").onclick = () => {
    const focused = document.body.classList.toggle("focused");
    $("focus").setAttribute("aria-pressed", focused);
    $("focus").firstElementChild.innerHTML = icon(focused ? "shrink" : "expand");
    $("focus").title = focused ? "Leave focus view (Esc)" : "Focus view";
  };
  function cursor(event) {
    const screen = new DOMPoint(event.clientX, event.clientY);
    return Scene.unproject(screen.matrixTransform($("camera").getScreenCTM().inverse()));
  }
  function hit(list, p) {
    const pos = Scene.project(p);
    const threshold = 12 / $("camera").getScreenCTM().a;
    return list.find(f => f.r > 0 && S.distance(f,p) <= f.r) ||
      list.filter(f => S.distance(Scene.project(f),pos) < threshold)
        .sort((a,b) => S.distance(a,p)-S.distance(b,p))[0];
  }
  function switchMode(next) {
    pause(); notice();
    mode = next;
    showProjection();
    drag = null;
    Scene.draft([]);
    $("editor").hidden = mode !== "edit";
    $("settings").hidden = mode === "edit";
    $("settings").inert = mode !== "play";
    $("editSurface").disabled = mode !== "play";
    all("[data-planar]").forEach(b => b.disabled = mode !== "play");
    $("file").disabled = mode !== "play";
    $("compare").hidden = mode !== "play" || !playback.length;
    $("identity").hidden=mode!=="play" || !moves.length || !!playback.length;
    $("focus").disabled = mode === "edit";
    $("viewport").classList.toggle("editing", mode !== "play");
    $("transport").hidden = mode !== "play" || !playback.length;
    $("legend").hidden = mode !== "play";
    $("drawing").hidden = mode !== "draw";
    $("picking").hidden = mode !== "pick";
    $("editing").hidden = mode !== "edit";
    if (mode !== "play") {
      view(1);
      $("viewport").closest("article").scrollIntoView({ block: "start" });
    }
  }
  function guideDrawing(error) {
    $("undo").disabled = !history.length;
    $("hint").classList.toggle("error", !!error);
    $("hint").textContent = error || (!pieces.length
      ? (kind === "arc" ? "Start on the outer rim, an inner boundary or a puncture." : "Click on the surface to start your curve.")
      : pieces.length > 1 && pieces.at(-1).length === 1
        ? "Continue from the orange point on the " + (planar ? "paired" : "opposite") + " rim."
        : (planar ? byType("handle").length ? "Add a point or enter a purple rim. " : "Click to add a point. " : "Click to add a point or enter a crosscap. ") + (kind === "arc"
          ? "Finish on a boundary or puncture." : "Click the first point to close the curve."));
    Scene.draft(pieces);
  }
  function leave() {
    switchMode("play");
    header(features); render();
  }
  $("draw").onclick = () => {
    pieces = []; history = [];
    switchMode("draw");
    $("drawTitle").textContent = kind === "arc" ? "Draw an arc" : "Draw a curve";
    render(); guideDrawing();
  };
  $("cancel").onclick = leave;
  $("undo").onclick = () => { if (history.length) pieces = history.pop(); guideDrawing(); };
  function draw(p) {
    const next = Pen.next(kind, pieces, p, features);
    if (next.error) return guideDrawing(next.error);
    history.push(pieces);
    pieces = next.pieces;
    if (!next.done) return guideDrawing();
    const item = { name: "Custom " + kind + " " + (library[kind].length + 1), pieces };
    library[kind].push(item);
    presets[kind].push(item);
    choices[kind] = presets[kind].length - 1;
    switchMode("play"); choose();
  }

  function selectPair(ids) {
    active().pair = ids;
    switchMode("play");
    configure(selected);
  }
  $("first").onchange = $("second").onchange = e => {
    if(active().op[0]==="R") return selectPair([$("first").value]);
    if (handleOp(active().op)) return selectPair(Surfaces.pairFor(features,active().op,$("first").value));
    const ids = [$("first").value,$("second").value];
    if (ids[0] === ids[1]) ids[e.target.id === "first" ? 1 : 0] = active().pair.find(id => id !== ids[0]);
    selectPair(ids);
  };
  $("swap").onclick = () => selectPair(active().pair.slice().reverse());
  $("pick").onclick = () => {
    picked = [];
    switchMode("pick");
    $("pickTitle").textContent = active().op[0] === "D" ? "Pick two punctures or inner boundaries" : "Pick two " + typeFor(active().op) + "s";
    $("pickHint").textContent = active().op[0] === "Y" ? "Select the core to slide first, then its partner." : "Click the first target in the starting diagram.";
    if (handleOp(active().op)) {
      $("pickTitle").textContent = "Pick a handle";
      $("pickHint").textContent = "Click either purple rim. Its matching rim is selected automatically.";
    }
    render();
  };
  $("abortPick").onclick = leave;
  function pick(p) {
    const item = hit(Surfaces.eligible(features, active().op), p);
    if (!item || picked.includes(item.id)) {
      $("pickHint").textContent = "Select " + (picked.length ? "a different " : "a ") + typeFor(active().op) + ".";
      return;
    }
    if (item.type==="handle") return selectPair([item.id,item.mate]);
    picked.push(item.id);
    if (picked.length === 2) return selectPair(picked);
    $("pickHint").textContent = sub(item.id) + " selected. Click the second target.";
    render();
  }

  // Edits use an isolated layout until Done. Snapshots are immutable, so
  // cancel and undo also work after a drag or after loading an example.
  const objectNames = { move: "Move", puncture: "Puncture", crosscap: "Crosscap", boundary: "Boundary", handle:"Handle" };
  const selectedObject = () => staged.find(f => f.id === objectId);
  const round = n => Math.round(n * 10000) / 10000;
  function editHint(error) {
    $("editHint").classList.toggle("error", !!error);
    $("editHint").textContent = error || (tool === "move"
      ? "Drag a feature to move it. Select one to edit its coordinates."
      : "Click the disk to place a " + tool + ". Drag existing items to move them.");
  }
  function updateEditor() {
    const item = selectedObject();
    $("total").textContent = countText(staged.length-byType("handle",staged).length/2, "feature");
    $("remove").lastChild.textContent = item?.type==="handle" ? "Remove both rims" : "Remove selected";
    $("inspector").hidden = !item;
    $("objects").innerHTML = staged.map(f => '<button aria-label="Select ' + f.id + '" data-object="' + f.id +
      '" aria-pressed="' + (item === f) + '"><i>' + icon(f.type) + '</i>' + sub(f.id,staged) + '</button>').join("");
    if (item) {
      $("posX").value = round(item.x);
      $("posY").value = round(item.y);
      $("radField").hidden = !item.r;
      $("size").value = round(item.r);
    }
    $("backEdit").disabled = !edits.length;
    $("redoEdit").disabled = !undos.length;
    $("toolName").textContent = objectNames[tool];
    all("[data-tool]").forEach(b => b.setAttribute("aria-pressed", b.dataset.tool === tool));
    header(staged); editHint(); render();
  }
  function commit(list, id) {
    D.check(list);
    edits.push({ list: staged, id: objectId });
    undos = [];
    staged = list; objectId = id;
    updateEditor();
  }
  function restore(stack, other) {
    if (!stack.length) return;
    other.push({ list: staged, id: objectId });
    const snap = stack.pop();
    staged = snap.list; objectId = snap.id;
    updateEditor();
  }
  function replace(patch) {
    const item=selectedObject();
    return staged.map(f => f.id === objectId ? { ...f, ...patch } :
      item?.type==="handle" && f.id===item.mate && patch.r!==undefined ? {...f,r:patch.r} : f);
  }
  function place(type, p) {
    if (planar && type === "crosscap" || !planar && type === "handle") return;
    if (type === "move") { objectId = null; return updateEditor(); }
    if (staged.length+(type==="handle"?2:1) > D.limits.features) return editHint("The disk supports up to 100 rims and punctures.");
    try {
      const list = type==="handle" ? D.addHandle(staged,round(p.x),round(p.y)) : D.add(staged, type, round(p.x), round(p.y));
      commit(list, list.at(-1).id);
    } catch (e) { editHint(e.message); }
  }
  $("editSurface").onclick = () => {
    staged = features; edits = []; undos = []; tool = "move"; objectId = null;
    switchMode("edit");
    document.querySelector("aside").scrollTop = 0;
    updateEditor();
  };
  $("abortEdit").onclick = leave;
  $("applyEdit").onclick = () => {
    const previous = current(), count = moves.length;
    if (staged === features) return leave();
    features = staged;
    moves = Surfaces.compatible(features, moves);
    switchMode("play");
    reloadPaths(previous);
    const messages = [];
    if (previous.name !== current().name && library[kind].includes(previous))
      messages.push("Your drawing no longer fits. It remains available on compatible layouts.");
    if (moves.length < count && moves.length) messages.push("Steps with missing targets were removed.");
    notice(messages.join(" "));
  };
  $("objects").onclick = e => {
    const b = e.target.closest("button");
    if (b) { objectId = b.dataset.object; tool = "move"; updateEditor(); }
  };
  $("remove").onclick = () => {
    const item=selectedObject();
    if (item) commit(staged.filter(f => f.id!==objectId && (item.type!=="handle" || f.id!==item.mate)),null);
  };
  $("blank").onclick = () => { tool = planar ? "puncture" : "crosscap"; commit([], null); };
  $("three").onclick = () => { tool = "move"; commit(ThreeBraid.example().features, null); };
  const torus = () => D.addHandle([],0,0,.14,.78);
  $("torus").onclick = () => { tool = "move"; commit(torus(),null); };
  $("double").onclick = () => { tool = "move"; commit(D.addHandle(D.addHandle([],0,.34,.12,.8),0,-.34,.12,.8),null); };
  $("classic").onclick = () => { tool = "move"; commit(D.base(), null); };
  $("mixed").onclick = () => {
    tool = "move";
    commit(D.example().features, null);
  };
  $("backEdit").onclick = () => restore(edits, undos);
  $("redoEdit").onclick = () => restore(undos, edits);
  for (const [id, key] of [["posX","x"],["posY","y"],["size","r"]]) {
    $(id).onchange = e => {
      try { commit(replace({ [key]: e.target.valueAsNumber }), objectId); }
      catch (err) { updateEditor(); editHint(err.message); }
    };
  }
  for (const b of all("[data-tool]")) {
    b.onclick = () => { tool = b.dataset.tool; objectId = null; updateEditor(); };
    b.ondragstart = e => {
      draggedTool = b.dataset.tool;
      e.dataTransfer.effectAllowed = "copy";
      e.dataTransfer.setData("text/plain", draggedTool);
    };
    b.ondragend = () => { draggedTool = null; };
  }
  $("scene").ondragover = e => {
    if (mode === "edit" && draggedTool) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; }
  };
  $("scene").ondrop = e => {
    if (mode !== "edit" || !draggedTool) return;
    e.preventDefault();
    place(draggedTool, cursor(e));
  };
  $("scene").onpointerdown = e => {
    if (e.button !== 0 || !e.isPrimary) return;
    const p = cursor(e);
    if (mode === "draw") return draw(p);
    if (mode === "pick") return pick(p);
    if (mode === "edit") {
      const item = hit(staged, p);
      if (!item) return place(tool, p);
      objectId = item.id;
      drag = { feature: true, dx: item.x - p.x, dy: item.y - p.y };
      $("scene").setPointerCapture(e.pointerId);
      updateEditor();
      return;
    }
    if (zoom === 1 && !playing && time === 0 && active() && active().op[0]!=="R") {
      const item = hit(Surfaces.eligible(features, active().op), p);
      if (item) { $("pick").click(); return pick(p); }
    }
    if (zoom > 1) {
      $("scene").setPointerCapture(e.pointerId);
      $("viewport").classList.add("panning");
      drag = { x: e.clientX, y: e.clientY, tx, ty, ratio: $("scene").getScreenCTM().a };
    }
  };
  $("scene").onpointermove = e => {
    if (mode === "draw") {
      if (e.pointerType !== "touch") Scene.draft(pieces, Pen.next(kind, pieces, cursor(e), features));
    } else if (mode === "edit" && drag?.feature) {
      const p = cursor(e);
      const pos = { x: round(p.x + drag.dx), y: round(p.y + drag.dy) };
      try {
        drag.next = D.check(replace(pos));
        paint(stationary(drag.next));
        $("posX").value = pos.x; $("posY").value = pos.y; editHint();
      } catch (err) { drag.next = null; editHint(err.message); }
    } else if (drag && !drag.feature) view(zoom, drag.tx + (e.clientX - drag.x) / drag.ratio, drag.ty + (e.clientY - drag.y) / drag.ratio);
  };
  $("scene").onpointerup = () => {
    if (!drag?.feature) return;
    const next = drag.next; drag = null;
    if (next) commit(next, objectId);
    else updateEditor();
  };
  $("scene").onlostpointercapture = () => {
    if (drag?.feature) updateEditor();
    drag = null; $("viewport").classList.remove("panning");
  };
  $("scene").onpointerleave = () => { if (mode === "draw") Scene.draft(pieces); };

  $("guide").onclick = () => { pause(); $("manual").showModal(); };
  $("classification").onclick = () => {
    if (!braid) return;
    pause();
    $("classificationResult").textContent = braid.type + " modulo boundary twists. Absolute trace " + Math.abs(braid.trace) +
      (braid.stretch ? ". Stretch factor " + braid.stretch.toFixed(6) : "") + ".";
    $("braidMatrix").innerHTML = '<div class="math-array" style="grid-template-columns:repeat(2,auto)">' +
      braid.matrix.flat().map(n => "<span>" + n + "</span>").join("") + "</div>";
    $("theory").showModal();
  };
  $("closeTheory").onclick = () => $("theory").close();
  $("theory").onclick = e => { if (e.target === $("theory")) $("theory").close(); };
  $("homology").onclick = () => {
    pause();
    const action = plan.matrix, source = plan.coordinates;
    if (!action.length) {
      $("basis").textContent="The unmarked disk has no first homology generators.";
      $("equation").textContent="H₁ = 0";
      document.querySelector(".math-key").hidden=true;
      $("reading").textContent="Every closed path represents zero, so the induced action is trivial.";
      $("action").showModal();
      return;
    }
    const array = rows => '<div class="math-array" style="grid-template-columns:repeat(' + rows[0].length +
      ',minmax(1em,auto))">' + rows.flat().map(n => '<span>' + String(n).replace("-", "−") + '</span>').join("") + '</div>';
    $("basis").textContent = "Basis order " + features.map(f => f.type==="handle"
      ? sub((features.findIndex(g=>g.id===f.mate)>features.indexOf(f)?"α":"β")+handleNumber(f.id))
      : sub(f.id)).join(", ") + "."+(byType("handle").length?" Each handle contributes a meridian α and a longitude β.":"");
    const image = source && action.map(row => [row.reduce((s, x, i) => s + x * source[i], 0)]);
    $("equation").innerHTML = array(action) + (source ? array(source.map(x => [x])) + "<span>=</span>" + array(image) : "");
    document.querySelector(".math-key").hidden = !source;
    $("reading").textContent = !source
      ? "This arc has an endpoint on an inner boundary or at a puncture. The matrix describes the surface action. No absolute class is assigned to this open arc."
      : kind === "arc" ? "Follow the arc from p to q and return counterclockwise along the outer boundary. The map fixes this return path."
      : "The vectors follow the tracing direction. Reversing the curve changes both signs.";
    $("action").showModal();
  };
  $("closeAction").onclick = () => $("action").close();
  $("action").onclick = e => { if (e.target === $("action")) $("action").close(); };
  $("close").onclick = () => $("manual").close();
  $("manual").onclick = e => { if (e.target === $("manual")) $("manual").close(); };
  function fileMenu(open) {
    $("fileMenu").hidden = !open; $("file").setAttribute("aria-expanded", open);
  }
  $("file").onclick = () => { if(playing) { pause(); render(); } fileMenu($("fileMenu").hidden); };
  document.addEventListener("click", e => { if (!e.target.closest("#file")) fileMenu(false); });
  function download(data, filename, type) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([data], { type }));
    link.download = filename;
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  $("export").onclick = () => {
    pause();
    render();
    if(space()) {
      orbitFast=false;
      paint(frame);
      canvas.toBlob(blob=>{
        if(blob) download(blob,"crosscap-3d-"+kind+".png","image/png");
        else notice("Could not export the 3D view.");
      });
      return;
    }
    const title = current().name + " · " + moves.map(m => m.op + "(" + m.pair.join(",") + ")").join(" → ") + " · " + $("time").textContent;
    download(Scene.diskSVG(frame, { ...options(), title }), "crosscap-" + kind + ".svg", "image/svg+xml;charset=utf-8");
  };
  $("save").onclick = () => {
    const project = { version: 1, planar, features, moves, path: { ...current(), kind }, time:rawTime(),
      display:{tightened,each:$("eachMove").checked,time,space:space(),closed:isClosed(),camera,xray:$("xray").checked,relations:$("reduce").checked,spaced} };
    download(JSON.stringify(project), "crosscap-lab.json", "application/json");
  };
  function loadProject(text, demo = false) {
    const data = D.readProject(text);
    const list = library[data.path.kind];
    const name = demo ? data.path.name : "Imported " + data.path.kind + " " + (list.length + 1);
    const item = list.find(p => p.name === name) || { name, pieces: data.path.pieces };
    const next = !data.features.some(f => f.type === "crosscap") && data.planar !== false;
    if (planar !== next) saved.set(planar, snapshot());
    separate = false;
    const display=data.display;
    tightened=display?.tightened!==false;
    eachOverride=typeof display?.each==="boolean"?display.each:null;
    $("reduce").checked=display?.relations!==false;
    $("xray").checked=display?.xray!==false;
    want3D=next && display?.space===true;
    capped=want3D && display?.closed===true;
    camera={...Render3D.defaults};
    for(const [k,a,b] of [["zoom",.6,3],["yaw",-7,7],["elevation",-Math.PI/2,Math.PI/2],
                         ["panX",-.8,.8],["panY",-.8,.8]]) {
      if(Number.isFinite(display?.camera?.[k])) camera[k]=clamp(display.camera[k],a,b);
    }
    setModel(next);
    kind = data.path.kind; features = data.features; moves = data.moves;
    if (!list.includes(item)) list.push(item);
    view(1); reloadPaths(item);
    const t=display?.time;
    const raw=Number.isFinite(t) && t>=0 && t<=duration() ? (tightened?readable.toRaw(t):t) : -1;
    seek(Math.abs(raw-data.time)<1e-8 ? t : playTime(data.time));
    if(display?.spaced===true && frame.spaced) { spaced=true; render(); }
  }
  $("demo").onclick = () => loadProject(JSON.stringify(D.example()), true);
  $("lanternDemo").onclick = () => loadProject(JSON.stringify(Words.example()), true);
  $("longDemo").onclick = () => {
    const data=ThreeBraid.example();
    data.moves[1].op="D-";
    data.moves=Array.from({length:7},(_,i)=>data.moves[i%2]);
    data.display={each:true,tightened:true,relations:true};
    data.time=5;
    loadProject(JSON.stringify(data),true);
  };
  $("arcDemo").onclick = () => {
    const data=ThreeBraid.example();
    data.moves[1].op="D-";
    data.time=2;
    loadProject(JSON.stringify(data),true);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) replay(readable.phases.find(p=>p.tightening));
  };
  $("torusDemo").onclick = () => {
    const features=torus();
    const path={kind:"arc",...D.presets(features).arc[0],name:"Across the torus"};
    loadProject(JSON.stringify({version:1,features,moves:[{op:"A",pair:["h1","h2"]}],path,time:0,display:{space:true}}),true);
  };
  $("twoDemo").onclick = () => {
    const features=D.addHandle(D.addHandle([],-.425,.06,.098,.405),.425,-.06,.098,.405);
    const [a,b,c,d]=features;
    const anchor=(p,s)=>S.point(p.x,p.y+s*p.r);
    const start=S.point(a.x,Math.sqrt(1-a.x*a.x)), end=S.point(d.x,-Math.sqrt(1-d.x*d.x));
    const middle=S.series(90,t=>{
      const u=1-t;
      return S.point(b.x+(c.x-b.x)*t*t*(3-2*t),(b.y-b.r)*u**3-.91*u*u*t+.91*u*t*t+(c.y+c.r)*t**3);
    });
    const path={kind:"arc",name:"Through two handles",pieces:[[start,anchor(a,1)],middle,[anchor(d,-1),end]]};
    const moves=[{op:"A",pair:[a.id,b.id]},{op:"A-",pair:[d.id,c.id]}];
    loadProject(JSON.stringify({version:1,features,moves,path,time:0,display:{space:true,camera:{yaw:.36,elevation:.53}}}),true);
  };
  $("braidDemo").onclick = $("tryBraid").onclick = () => loadProject(JSON.stringify(ThreeBraid.example()), true);
  $("open").onclick = () => $("importFile").click();
  $("importFile").onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = "";
    try {
      if (file.size > D.limits.bytes) throw new Error("Choose a project under 2 MB.");
      loadProject(await file.text());
    } catch (err) { notice("Could not open project. " + err.message); }
  };
  document.addEventListener("keydown", e => {
    if ($("manual").open || $("action").open || $("theory").open) return;
    if (mode === "edit" && !e.target.matches("input")) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault(); $(e.shiftKey ? "redoEdit" : "backEdit").click(); return;
      }
      if (e.key === "Delete" && objectId) $("remove").click();
    }
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.key === "Escape") {
      if (!$("fileMenu").hidden) fileMenu(false);
      else if (mode !== "play") leave();
      else if (document.body.classList.contains("focused")) $("focus").click();
    }
    if (mode !== "play" || e.target.matches("select, input[type=checkbox], button:focus-visible")) return;
    if (e.code === "Space") {
      e.preventDefault();
      if (!e.repeat) togglePlay();
    }
  });
  setModel(false);
  reloadPaths();
  view(1);
})();
