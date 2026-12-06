// 행사 기록 페이지: 사진 분류 탭 + 크게 보기
(function () {
  var gal = document.getElementById('gallery');
  if (!gal) return;
  var figs = Array.prototype.slice.call(gal.querySelectorAll('figure'));

  document.querySelectorAll('.gal-tabs button').forEach(function (b) {
    b.addEventListener('click', function () {
      var f = b.getAttribute('data-f');
      document.querySelectorAll('.gal-tabs button').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      figs.forEach(function (fig) { fig.hidden = !(f === 'all' || fig.getAttribute('data-g') === f); });
    });
  });

  var lb = document.getElementById('lightbox');
  var img = lb.querySelector('img'), cap = lb.querySelector('p');
  var cur = 0;
  function visible() { return figs.filter(function (f) { return !f.hidden; }); }
  function show(i) {
    var v = visible(); if (!v.length) return;
    cur = (i + v.length) % v.length;
    var t = v[cur].querySelector('img');
    img.src = t.getAttribute('data-full'); img.alt = t.alt;
    cap.textContent = v[cur].querySelector('figcaption').textContent;
  }
  function open(fig) { show(visible().indexOf(fig)); lb.classList.add('open'); lb.setAttribute('aria-hidden', 'false'); document.body.style.overflow = 'hidden'; }
  function close() { lb.classList.remove('open'); lb.setAttribute('aria-hidden', 'true'); document.body.style.overflow = ''; }

  figs.forEach(function (fig) {
    fig.addEventListener('click', function () { open(fig); });
    fig.addEventListener('keydown', function (e) { if (e.key === 'Enter') open(fig); });
  });
  lb.querySelector('.x').addEventListener('click', close);
  lb.querySelector('.prev').addEventListener('click', function (e) { e.stopPropagation(); show(cur - 1); });
  lb.querySelector('.next').addEventListener('click', function (e) { e.stopPropagation(); show(cur + 1); });
  lb.addEventListener('click', function (e) { if (e.target === lb) close(); });
  document.addEventListener('keydown', function (e) {
    if (!lb.classList.contains('open')) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowLeft') show(cur - 1);
    if (e.key === 'ArrowRight') show(cur + 1);
  });
})();
