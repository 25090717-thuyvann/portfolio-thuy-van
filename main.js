const nav = document.querySelector('nav');
const menu = document.querySelector('.menu');
const links = [...nav.querySelectorAll('a')];
const sections = links.map(a => document.querySelector(a.hash));

function toggleMenu(open) {
  nav.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-label', open ? 'Đóng menu' : 'Mở menu');
}
menu.onclick = () => toggleMenu(!nav.classList.contains('open'));
document.addEventListener('click', event => {
  if (!menu.contains(event.target)) toggleMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && nav.classList.contains('open')) {
    toggleMenu(false);
    menu.focus();
  }
});
function updateSection() {
  let current = 0;
  sections.forEach((section, i) => {
    if (section.getBoundingClientRect().top < innerHeight * .4) current = i;
  });
  if (innerHeight + scrollY >= document.documentElement.scrollHeight - 2) current = sections.length - 1;
  links.forEach((link,i) => {
    if (current === i) link.setAttribute('aria-current','location');
    else link.removeAttribute('aria-current');
  });
}
addEventListener('scroll', updateSection, {passive:true});
addEventListener('resize', updateSection);
updateSection();

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const root = document.documentElement;
let turn;

function flipPage(area, backward, change) {
  turn?.skipTransition();
  if (reducedMotion.matches || !document.startViewTransition) {
    change();
    return;
  }
  root.dataset.turn = area;
  root.classList.toggle('backward', backward);
  const current = document.startViewTransition(change);
  turn = current;
  // A second click can interrupt an in-progress snapshot.
  current.ready.catch(() => {});
  current.finished.finally(() => {
    if (turn !== current) return;
    turn = null;
    delete root.dataset.turn;
    root.classList.remove('backward');
  });
}

// Keep native scrolling and deep links. Turn only on deliberate navigation.
document.querySelectorAll('a[href^="#"]').forEach(link => {
  const target = document.getElementById(link.hash.slice(1));
  if (!target) return;
  link.addEventListener('click', event => {
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    toggleMenu(false);
    const offset = target.getBoundingClientRect().top - document.querySelector('header').offsetHeight;
    function jump() {
      if (location.hash !== link.hash) history.pushState(null, '', link.hash);
      target.tabIndex = -1;
      target.focus({preventScroll:true});
      target.scrollIntoView({block:'start',behavior:'instant'});
      updateSection();
    }
    if (Math.abs(offset) < 4) jump();
    else flipPage('site', offset < 0, jump);
  });
});

if ('IntersectionObserver' in window) {
  const entrance = new IntersectionObserver(entries => {
    for (const entry of entries) {
      // Start once a strip is visible. Only reset after leaving the viewport.
      if (!entry.isIntersecting) entry.target.classList.remove('arrived');
      else if (entry.intersectionRatio >= .05) entry.target.classList.add('arrived');
    }
  }, {threshold:[0,.05]});
  document.querySelectorAll('.paper,.bio,.notebook,.postage,.project-spread,.summary-cover,.summary-note').forEach(item => entrance.observe(item));
}
document.querySelectorAll('.projects ol, .summary-note ul').forEach(list => {
  [...list.children].forEach((item,i) => item.style.setProperty('--order',i));
});


const dots = [[14,17,3.5],[37,18,1.5],[46,12,1],[54,23,3.6],[65,17,2],[78,13,3.7],[89,29,1.1],[8,53,3.4],[14,41,1.1],[23,64,2.8],[35,61,1.5],[18,77,1.1],[29,73,1],[47,66,1],[89,45,2.7],[74,76,1.3],[61,80,1.9],[34,85,2.6],[12,31,1.8],[52,11,1.5],[83,59,1.5],[42,25,1.1]];
const confetti = document.querySelector('.confetti');
dots.forEach(([x,y,size],i) => {
  const style = 'left:'+x+'%;top:'+y+'%;width:'+size+'%;transform:rotate('+i*31+'deg)';
  confetti.insertAdjacentHTML('beforeend', size <= 1.3 ? '<i style="'+style+'"></i>' :
    '<svg style="'+style+'" viewBox="0 0 32 32"><path d="M13 4Q16 -2 19 4L22 9L28 10Q34 11 30 16L25 21L26 27Q27 33 21 30L16 27L10 30Q4 33 5 26L6 20L2 16Q-2 11 4 10L10 9Z"/></svg>');
});

// One sheet at a time. The PDF and the preview share the same page numbers.
const dialog = document.querySelector('#report');
const reader = dialog.querySelector('.reader');
const pages = dialog.querySelector('#pages');
const zoom = dialog.querySelector('#zoom');
const overview = dialog.querySelector('#overview');
const shortcuts = dialog.querySelector('.shortcuts');
const previous = dialog.querySelector('.previous');
const next = dialog.querySelector('.next');
const counter = dialog.querySelector('.pager output');
const picker = dialog.querySelector('.page-picker select');
const download = dialog.querySelector('#download');
const pager = dialog.querySelector('.pager');
const promptControls = dialog.querySelector('.prompt-controls');
const taskOptions = promptControls.querySelector('.task-options');
const levelOptions = promptControls.querySelector('.level-options');
const promptQuote = reader.querySelector('.prompt-quote');
const collaborationControls = dialog.querySelector('.collaboration-controls');
const toolOptions = collaborationControls.querySelector('.tool-options');
let lesson, number, position, request = 0;
let touchStart;

function setZoom(value) {
  pages.classList.toggle('zoomed', value);
  zoom.setAttribute('aria-pressed', String(value));
  zoom.title = value ? 'Thu nhỏ' : 'Phóng to';
  zoom.setAttribute('aria-label', zoom.title);
}
function toggleZoom(x, y) {
  const rect = pages.getBoundingClientRect();
  const area = reader.getBoundingClientRect();
  const dx = x == null ? area.width/2 : x-area.left;
  const dy = y == null ? Math.min(area.height,rect.height)/2 : y-area.top;
  setZoom(!pages.classList.contains('zoomed'));
  const ratio = pages.offsetWidth / rect.width;
  const left = x == null && number === 1 ? pages.offsetWidth*.73-reader.clientWidth/2 : (dx+reader.scrollLeft)*ratio-dx;
  reader.scrollTo(left,(dy+reader.scrollTop)*ratio-dy);
}
zoom.onclick = () => toggleZoom();
pages.ondblclick = event => {
  if (event.target.tagName === 'IMG') toggleZoom(event.clientX,event.clientY);
};

// Each step uses just its illustrations from the corresponding 1440 × 810 sheet.
// The rectangles are [left, top, width, height] in PDF coordinates.
const fileSteps = [
  ["Mở File Explorer","Nhấn tổ hợp phím Windows + E hoặc nhấp vào biểu tượng thư mục màu vàng trên thanh tác vụ.",[[768,439,606,59]]],
  ["Truy cập ổ đĩa/thư mục","Ở cột bên trái, nhấp vào This PC, sau đó nhấp đúp vào một ổ đĩa không phải ổ hệ thống (ví dụ: ổ D: hoặc E:).",[[1015,335,335,151]]],
  ["Tạo thư mục mới","Nhấp chuột phải vào một khoảng trống, chọn New → Folder. Đặt tên thư mục là ThucHanh_TaThiThuyVan.",[[1180,334,150,131],[744,478,626,35]]],
  ["Vào thư mục vừa tạo","Nhấp đúp vào thư mục ThucHanh_TaThiThuyVan.",[[768,426,595,71]]],
  ["Tạo tệp tin văn bản","Nhấp chuột phải vào khoảng trống, chọn New → Text Document. Đặt tên là GhiChu.txt. Nhấn Enter.",[[1194,316,178,160],[770,415,466,105]]],
  ["Đổi tên tệp tin","Nhấp chuột phải vào tệp GhiChu.txt, chọn Rename. Đổi tên thành GhiChuQuanTrong.txt. Nhấn Enter.",[[757,380,584,163]]],
  ["Tạo thư mục con","Trong thư mục ThucHanh_TaThiThuyVan, nhấp chuột phải → New → Folder. Đặt tên là TaiLieu.",[[756,400,611,132]]],
  ["Sao chép tệp tin (Copy & Paste)","Nhấp chuột phải vào tệp GhiChuQuanTrong.txt, chọn Copy. Nhấp đúp vào thư mục TaiLieu, nhấp chuột phải vào khoảng trống bên trong, chọn Paste (hoặc nhấn Ctrl + V). Bây giờ bạn có một bản sao của tệp trong thư mục TaiLieu.",[[1014,315,364,221]]],
  ["Di chuyển tệp tin (Cut & Paste)","Quay lại thư mục ThucHanh_TaThiThuyVan. Tạo một tệp mới tên là DiChuyen.txt. Nhấp chuột phải vào tệp DiChuyen.txt → chọn Cut. Nhấp đúp vào thư mục TaiLieu, nhấp chuột phải vào khoảng trống → chọn Paste (hoặc nhấn Ctrl + V): Tệp gốc đã biến mất khỏi vị trí cũ và chỉ còn ở vị trí mới.",[[991,313,381,231]]],
  ["Xóa tệp tin","Trong thư mục TaiLieu, nhấp chuột phải vào tệp GhiChuQuanTrong.txt → chọn Delete. Tệp sẽ được chuyển vào Thùng rác (Recycle Bin).",[[788,412,539,98]]],
  ["Xóa vĩnh viễn","Chọn tệp DiChuyen.txt, nhấn giữ phím Shift và nhấn phím Delete. Một cảnh báo sẽ hiện ra. Nếu đồng ý, tệp sẽ bị xóa vĩnh viễn mà không qua Thùng rác.",[[1004,318,362,174]]],
  ["Khôi phục từ Thùng rác (Tùy chọn)","Tìm biểu tượng Recycle Bin trên màn hình nền, nhấp đúp để mở. Tìm tệp GhiChuQuanTrong.txt đã xóa, nhấp chuột phải vào nó và chọn Restore.",[[996,314,366,227]]],
];

function openFileLesson() {
  pages.style.aspectRatio = 'auto';
  pages.replaceChildren(document.querySelector('#file-lesson').content.cloneNode(true));
  const buttons = pages.querySelector('.step-buttons');
  const content = pages.querySelector('#step-content');
  fileSteps.forEach(([title, instruction, illustrations], i) => {
    const button = document.createElement('button');
    button.textContent = i + 1;
    button.title = title;
    button.setAttribute('aria-label', 'Bước '+(i+1));
    button.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-controls', content.id);
    button.onclick = () => {
      if (button.getAttribute('aria-pressed') === 'true') return;
      buttons.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed','false');
      button.setAttribute('aria-pressed','true');
      const detail = document.createElement('div');
      detail.className = 'step-detail';
      const heading = document.createElement('h5');
      heading.textContent = 'Bước '+(i+1)+'. '+title;
      const text = document.createElement('p');
      text.textContent = instruction;
      detail.append(heading,text);
      for (const [x,y,w,h] of illustrations) {
        const crop = document.createElement('div');
        crop.className = 'step-image';
        crop.style.aspectRatio = w+' / '+h;
        crop.style.maxWidth = (w/h*12)+'em';
        const img = new Image();
        img.alt = 'Minh họa '+title;
        img.style.width = 1440/w*100+'%';
        img.style.transform = 'translate('+(-x/1440*100)+'%,'+(-y/810*100)+'%)';
        img.src = 'baitap/1-'+(i+2)+'.webp';
        crop.append(img);
        detail.append(crop);
      }
      content.replaceChildren(detail);
      if (content.getBoundingClientRect().top > reader.getBoundingClientRect().bottom - 140) {
        reader.scrollTop += buttons.getBoundingClientRect().top - reader.getBoundingClientRect().top - 10;
      }
    };
    buttons.append(button);
  });
  dialog.querySelector('#report-title').textContent = 'Bài 1 · Tệp và thư mục';
  dialog.showModal();
  reader.scrollTo(0,0);
}

// Bài 3 uses the overview's task links and each task's three prompt links.
// Switching tasks keeps the current prompt level for direct comparison.
function updatePromptControls(index) {
  promptControls.hidden = index === 1;
  promptQuote.hidden = true;
  if (index === 1) return;
  const tasks = lesson[0].links.map(link => link[4]);
  const active = tasks.find(task => task === index || lesson[task-1].links.some(link => link[4] === index));
  const levels = lesson[active-1].links;
  const level = levels.findIndex(link => link[4] === index);
  function option(group, key, label, title, selected, target) {
    let button = group.children[key];
    if (!button) {
      button = document.createElement('button');
      button.textContent = label;
      button.title = title;
      button.setAttribute('aria-label',title);
      button.setAttribute('aria-controls','pages');
      group.append(button);
    }
    button.setAttribute('aria-pressed',String(selected));
    button.onclick = () => showPage(target);
  }
  tasks.forEach((task,i) => {
    const menu = lesson[task-1];
    option(taskOptions,i,'Tác vụ '+(i+1),menu.name,task === active,
      level < 0 ? task : menu.links[level][4]);
  });
  // The task menu already has clickable prompt choices on the original artwork.
  levelOptions.hidden = level < 0;
  if (level < 0) return;
  levels.forEach((link,i) => {
    option(levelOptions,i,link[5].replace(/^Prompt /,'').replace(/^./,c=>c.toUpperCase()),link[5],i === level,link[4]);
  });
  const text = lesson[index-1].text;
  const start = text.indexOf('“');
  if (start >= 0) {
    promptQuote.textContent = text.slice(start);
    promptQuote.hidden = false;
  }
}

// Keep the lesson underneath the tool dialog, including its zoom and scroll position.
const toolPopup = document.querySelector('#tool-popup');
const toolPreview = toolPopup.querySelector('.tool-preview');
const toolZoom = toolPopup.querySelector('#tool-zoom');
const toolCaptions = {
  'Trello': 'Mình chia công việc thành 5 trạng thái từ Backlog đến Done và dùng nhãn màu để phân biệt các hạng mục của dự án.',
  'Google Docs': 'Mình viết phần mở đầu cho bộ nhận diện thương hiệu EcoVibe và góp ý trực tiếp vào bài viết của các thành viên trong nhóm.',
  'Google Drive': 'Mình sắp xếp tài liệu theo từng cấp thư mục, đánh số thứ tự và đặt tên tệp để cả nhóm dễ tìm kiếm.',
  'Messenger': 'Mình dùng Messenger để trao đổi, góp ý và thảo luận với các thành viên trong nhóm trong suốt tuần làm việc.'
};
// Bài 5 shares two PDF sheets between three tools. Each entry pairs the
// searchable prompt text with its illustration in the original 1440 × 3240 sheet.
const aiTools = {
  'ChatGPT': [
    [2,'Đề xuất ý tưởng dự án:', 'Prompt 2', [58,343,626,344]],
    [2,'Xây dựng nội dung chi tiết 7 ngày giảm nhựa:', 'Prompt 3', [65,865,612,335]],
    [2,'Tối ưu nội dung:', 'II. Google Gemini', [65,1376,612,333]]
  ],
  'Gemini': [
    [2,'Tạo hình ảnh minh họa riêng lẻ', 'Sản phẩm ứng dụng AI', [65,1961,612,335]],
    [3,'Tạo bản mô phỏng hoàn chỉnh', 'Prompt 3', [58,305,626,344]],
    [3,'Điều chỉnh thiết kế', 'III. Canva AI', [58,830,626,341]]
  ],
  'Canva AI': [
    [3,'Prompt:', null, [67,1438,606,639]]
  ]
};
// These sections are repeated on both long sheets. Show each one once.
const aiSections = dialog.querySelector('.ai-sections');
const aiTopics = [
  ['Sản phẩm', 'Sản phẩm ứng dụng AI', 'Công cụ Làm tốt', [716,14,710,1010]],
  ['So sánh', 'Công cụ Làm tốt', 'Kết luận', [716,1024,710,1324]],
  ['Kết luận', 'Kết luận', null, [0,2348,1440,892]]
];
for (const [label,start,end,rect] of aiTopics) {
  const button = document.createElement('button');
  button.textContent = label;
  button.setAttribute('aria-haspopup','dialog');
  button.setAttribute('aria-controls',toolPopup.id);
  button.onclick = () => {
    const content = document.createElement('div');
    content.className = 'ai-content ai-summary';
    const text = lesson[1].text;
    const alt = text.slice(text.indexOf(start),end ? text.indexOf(end) : undefined);
    appendAiImage(content,2,rect,alt,true);
    showToolPopup(label,content,true);
  };
  aiSections.firstElementChild.append(button);
}
function appendAiImage(item,sheet,[x,y,w,h],alt,hasText) {
  const crop = document.createElement('div');
  crop.className = 'ai-example';
  crop.style.aspectRatio = w+' / '+h;
  const image = new Image();
  image.alt = alt;
  image.draggable = false;
  image.style.width = 1440/w*100+'%';
  image.style.transform = 'translate('+(-x/1440*100)+'%,'+(-y/lesson[sheet-1].height*100)+'%)';
  const source = document.createElement('a');
  source.href = download.href+'#page='+sheet;
  source.target = '_blank';
  source.rel = 'noopener';
  source.textContent = 'Xem trong PDF Bài 5';
  source.hidden = hasText;
  image.onerror = () => {
    crop.hidden = true;
    source.hidden = false;
  };
  image.src = 'baitap/5-'+sheet+'.webp';
  crop.append(image);
  item.append(crop,source);
}
function openAiTool(name) {
  const content = document.createElement('div');
  content.className = 'ai-content';
  const entries = aiTools[name];
  entries.forEach(([sheet,marker,end,rect],i) => {
    const page = lesson[sheet-1];
    const start = page.text.indexOf(marker);
    const stop = end ? page.text.indexOf(end,start+marker.length) : page.text.length;
    const title = name === 'Canva AI' ? 'Tạo infographic hoàn chỉnh' : marker.replace(/:$/,'');
    const item = document.createElement('div');
    const heading = document.createElement('h4');
    heading.textContent = (entries.length > 1 ? 'Prompt '+(i+1)+' · ' : 'Prompt · ')+title;
    const text = document.createElement('p');
    if (start >= 0 && stop > start) text.textContent = page.text.slice(start+marker.length,stop).trim();
    item.append(heading,text);
    appendAiImage(item,sheet,rect,name+' · '+title,!!text.textContent);
    content.append(item);
  });
  showToolPopup(name,content,true);
}
function openSection(target, label) {
  const content = document.createElement('div');
  content.className = 'section-sheets';
  // PDF pages 3 and 4 repeat section 2. Page 4 uses the wording shown in the portfolio.
  const sheet = target === 3 ? 4 : target;
  const page = lesson[sheet-1];
  const image = new Image();
  image.width = 1440;
  image.height = page.height;
  image.alt = label+'. '+page.text;
  image.draggable = false;
  image.onerror = () => {
    const fallback = document.createElement('a');
    fallback.href = download.href+'#page='+sheet;
    fallback.target = '_blank';
    fallback.rel = 'noopener';
    fallback.textContent = 'Mở '+label+' trong PDF Bài 6';
    image.replaceWith(fallback);
  };
  image.src = 'baitap/6-'+sheet+'.webp';
  content.append(image);
  showToolPopup(label,content,true);
}
function setToolZoom(enlarged, x = toolPreview.clientWidth/2, y = toolPreview.clientHeight/2) {
  const content = toolPreview.firstElementChild;
  const ratio = (toolPreview.scrollLeft+x)/(content?.offsetWidth || 1);
  const row = (toolPreview.scrollTop+y)/(content?.offsetHeight || 1);
  toolPreview.classList.toggle('zoomed',enlarged);
  toolZoom.setAttribute('aria-pressed',String(enlarged));
  toolZoom.title = enlarged ? 'Thu nhỏ ảnh' : 'Phóng to ảnh';
  toolZoom.setAttribute('aria-label',toolZoom.title);
  if (content && (enlarged || toolPopup.classList.contains('document-popup'))) {
    toolPreview.scrollTo(ratio*content.offsetWidth-x,row*content.offsetHeight-y);
  }
  else toolPreview.scrollTo(0,0);
}
function showToolPopup(name,content,scrollable = false) {
  toolPopup.classList.toggle('document-popup',scrollable);
  toolPopup.querySelector('#tool-close').setAttribute('aria-label',number === 6 ? 'Đóng mục' : 'Đóng cửa sổ công cụ');
  toolPopup.querySelector('#tool-title').textContent = name;
  toolPopup.querySelector('.tool-caption').textContent = toolCaptions[name] || '';
  toolPreview.setAttribute('aria-label',scrollable ? 'Nội dung · '+name : 'Hình minh họa công cụ');
  toolZoom.disabled = false;
  toolPreview.replaceChildren(content);
  toolPopup.showModal();
  setToolZoom(false);
  toolPreview.scrollTo(0,0);
  toolPopup.querySelector('.tool-body').scrollTop = 0;
}
function openTool(target) {
  const page = lesson[target-1];
  const image = new Image();
  image.alt = page.text;
  image.draggable = false;
  image.onerror = () => {
    if (!image.isConnected) return;
    const fallback = document.createElement('a');
    fallback.href = download.href+'#page='+target;
    fallback.target = '_blank';
    fallback.rel = 'noopener';
    fallback.textContent = 'Mở nội dung trong PDF Bài 4';
    toolPreview.replaceChildren(fallback);
    toolZoom.disabled = true;
  };
  image.src = 'baitap/4-'+target+'.webp';
  showToolPopup(page.name,image);
}
toolZoom.onclick = () => setToolZoom(!toolPreview.classList.contains('zoomed'));
toolPreview.onclick = event => {
  if (event.target.tagName !== 'IMG') return;
  const rect = toolPreview.getBoundingClientRect();
  setToolZoom(!toolPreview.classList.contains('zoomed'),event.clientX-rect.left,event.clientY-rect.top);
};
toolPopup.querySelector('#tool-close').onclick = () => toolPopup.close();
toolPopup.onclick = event => { if (event.target === toolPopup) toolPopup.close(); };
toolPopup.onclose = () => { if (!toolPopup.open) toolPreview.replaceChildren(); };

function makeLink(target, label, offset) {
  const button = document.createElement('button');
  button.textContent = label;
  button.title = label;
  button.setAttribute('aria-label',button.title);
  let openPopup;
  if (number === 6) openPopup = () => openSection(target,label);
  if (number === 5 && Object.hasOwn(aiTools,label)) openPopup = () => openAiTool(label);
  if (number === 4 && lesson[0].links.some(link => link[4] === target)) openPopup = () => openTool(target);
  if (openPopup) {
    button.setAttribute('aria-haspopup','dialog');
    button.setAttribute('aria-controls',toolPopup.id);
    button.onclick = openPopup;
  } else {
    button.setAttribute('aria-controls','pages');
    button.onclick = () => showPage(target,offset);
  }
  return button;
}
// Bài 4 has four tool cards on its cover. The conclusion is a separate sheet.
function updateToolOptions(index) {
  if (!toolOptions.childElementCount) {
    const targets = [...lesson[0].links.map(link => link[4]), 2];
    for (const target of targets) {
      const button = makeLink(target, lesson[target-1].name, 0);
      button.dataset.page = target;
      toolOptions.append(button);
    }
  }
  for (const button of toolOptions.children) {
    if (!button.hasAttribute('aria-haspopup')) button.setAttribute('aria-pressed', String(Number(button.dataset.page) === index));
  }
  collaborationControls.hidden = false;
}
function drawPage(index, img, offset) {
  const page = lesson[index-1];
  position = index;
  if (index === 1 || page.links.length || pager.hidden) setZoom(false);
  if (number === 3) updatePromptControls(index);
  if (number === 4) updateToolOptions(index);
  reader.removeAttribute('aria-busy');
  pages.style.aspectRatio = '1440 / '+page.height;
  pages.replaceChildren(img);
  shortcuts.replaceChildren();
  if (!img.naturalWidth) {
    const fallback = document.createElement('a');
    fallback.href = download.href;
    fallback.textContent = 'Không tải được trang. Mở bản PDF';
    pages.replaceChildren(fallback);
  } else {
    for (const [x,y,w,h,target,label,anchor] of page.links) {
      const button = makeLink(target,label,anchor);
      button.className = 'hotspot';
      Object.assign(button.style, {
        left:x/1440*100+'%', top:y/page.height*100+'%',
        width:w/1440*100+'%', height:h/page.height*100+'%'
      });
      button.style.setProperty('--delay',pages.childElementCount*45+'ms');
      pages.append(button);
      if (number !== 4) shortcuts.append(makeLink(target,label,anchor));
    }
  }
  updatePageNavigation(index);
  reader.scrollTo(0,offset*pages.offsetWidth/1440);
  if (document.activeElement === document.body || document.activeElement.disabled) reader.focus({preventScroll:true});
  if (index < lesson.length) {
    const preload = new Image();
    preload.fetchPriority = 'low';
    preload.src = 'baitap/'+number+'-'+(index+1)+'.webp';
  }
}
function updatePageNavigation(index) {
  previous.disabled = index === 1;
  overview.disabled = index === 1;
  next.disabled = index === lesson.length;
  picker.value = index;
  counter.textContent = 'Trang '+index+' / '+lesson.length;
  dialog.style.setProperty('--progress',index/lesson.length*100+'%');
  dialog.querySelector('#report-title').textContent = 'Bài '+number+' · '+lesson[index-1].name;
  const labels = [
    [previous, number === 2 && index === 3 ? 'Bảng trước' : 'Trang trước'],
    [next, number === 2 && index === 2 ? 'Bảng sau' : 'Trang sau']
  ];
  for (const [button, label] of labels) {
    button.querySelector('span').textContent = label;
    button.setAttribute('aria-label', label);
  }
}

// The two evaluation sheets share their heading, background and notes.
function updateEvaluationTable(index, img) {
  const base = pages.firstElementChild;
  let overlay = pages.querySelector('.evaluation-table');
  if (!overlay) {
    overlay = img;
    overlay.dataset.page = String(index);
    overlay.className = 'evaluation-table';
    overlay.setAttribute('aria-hidden', 'true');
    pages.append(overlay);
  }
  const showOverlay = Number(overlay.dataset.page) === index;
  const opacity = showOverlay ? 1 : 0;
  if (!reducedMotion.matches && overlay.animate) {
    const from = overlay.getAnimations().length ? getComputedStyle(overlay).opacity : 1 - opacity;
    overlay.getAnimations().forEach(animation => animation.cancel());
    overlay.animate([{opacity: from}, {opacity}], {duration: 220, easing: 'ease-out'});
  }
  overlay.style.opacity = opacity;
  base.alt = img.alt;
  position = index;
  reader.removeAttribute('aria-busy');
  updatePageNavigation(index);
  if (document.activeElement === document.body || document.activeElement.disabled) reader.focus({preventScroll:true});
}

async function showPage(index,offset = 0) {
  if (number === 1 || !dialog.open || !lesson[index-1] || index === position) return;
  const id = ++request;
  const page = lesson[index-1];
  const img = new Image();
  img.alt = 'Bài '+number+', trang '+index+'. '+page.name+'. '+page.text;
  img.draggable = false;
  img.src = 'baitap/'+number+'-'+index+'.webp';
  reader.setAttribute('aria-busy','true');
  try { await img.decode(); } catch { /* A direct PDF link remains available. */ }
  if (id !== request || !dialog.open) return;
  const paint = () => {
    if (id !== request || !dialog.open) return;
    drawPage(index,img,offset);
  };
  if (number === 2 && position >= 2 && index >= 2 && img.naturalWidth && pages.firstElementChild instanceof HTMLImageElement) {
    updateEvaluationTable(index, img);
  } else if (!position || pager.hidden) paint();
  else if (document.startViewTransition && !reducedMotion.matches) flipPage('report',index < position,paint);
  else {
    const backward = index < position;
    paint();
    if (!reducedMotion.matches && pages.animate) {
      pages.animate([{opacity:.25,transform:'translateX('+(backward ? '-' : '')+'4%)'}, {opacity:1,transform:'none'}],{duration:300,easing:'ease-out'});
    }
  }
}
previous.onclick = () => showPage(position-1);
next.onclick = () => showPage(position+1);
overview.onclick = () => showPage(1);
picker.onchange = () => showPage(Number(picker.value));
dialog.addEventListener('keydown',event => {
  if (pager.hidden || event.target === picker || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat) return;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    if (pages.classList.contains('zoomed') && event.target === reader) return;
    event.preventDefault();
    showPage(position+(event.key === 'ArrowLeft' ? -1 : 1));
  }
});
reader.addEventListener('touchstart',event => {
  touchStart = !pager.hidden && event.touches.length === 1 ? event.touches[0] : null;
},{passive:true});
reader.addEventListener('touchend',event => {
  if (!touchStart || pages.classList.contains('zoomed') || window.visualViewport?.scale > 1) return;
  const dx = event.changedTouches[0].clientX - touchStart.clientX;
  const dy = event.changedTouches[0].clientY - touchStart.clientY;
  touchStart = null;
  if (Math.abs(dx)>55 && Math.abs(dx)>2*Math.abs(dy)) showPage(position+(dx<0 ? 1 : -1));
},{passive:true});
function openReport(link,index) {
  number = index+1;
  lesson = lessons[index];
  position = 0;
  dialog.querySelector('#report-title').textContent = 'Bài '+number;
  download.href = link.href;
  download.download = 'Bai-'+number+'-Ta-Thi-Thuy-Van.pdf';
  setZoom(false);
  dialog.classList.toggle('steps-mode',number === 1);
  const directSelection = [3,4,5,6].includes(number);
  dialog.classList.toggle('selection-mode',directSelection);
  pager.hidden = number === 1 || directSelection;
  aiSections.hidden = number !== 5;
  collaborationControls.hidden = true;
  promptControls.hidden = promptQuote.hidden = true;
  touchStart = null;
  overview.disabled = true;
  shortcuts.replaceChildren();
  reader.removeAttribute('aria-busy');
  if (number === 1) return openFileLesson();
  pages.style.aspectRatio = '1440 / '+lesson[0].height;
  picker.replaceChildren(...lesson.map((page,i) => new Option((i+1)+'. '+page.name,i+1)));
  counter.textContent = 'Trang 1 / '+lesson.length;
  previous.disabled = next.disabled = overview.disabled = true;
  dialog.style.setProperty('--progress','0%');
  dialog.showModal();
  showPage(1);
}
document.querySelectorAll('.projects ol a').forEach((link,i) => {
  link.addEventListener('click',event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !dialog.showModal || typeof lessons === 'undefined') return;
    event.preventDefault();
    openReport(link,i);
  });
});
dialog.querySelector('#close').onclick = () => dialog.close();
dialog.onclick = event => { if (event.target === dialog) dialog.close(); };
dialog.onclose = () => {
  if (dialog.open) return;
  request++;
  if (root.dataset.turn === 'report') turn?.skipTransition();
  pages.replaceChildren();
  shortcuts.replaceChildren();
};
