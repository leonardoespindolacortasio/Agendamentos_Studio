// Substitua pela URL da implantação do Google Apps Script (Web App)
const API_URL = 'https://script.google.com/macros/s/AKfycbwFYlUYrMBLWiMvI8zNe1XK5iHH-chdpAx9tkkbJ0o5ENFjOdG1SqQ4KgQ7CeETWDgP/exec';
// Opcional: número do studio (com DDI 55) para o botão de comprovante no WhatsApp
const STUDIO_WHATSAPP = '5524988283982';

const state = {
  services: [],
  selectedService: null,
  selectedDate: '',
  selectedSlot: '',
  weekStart: '',
  lastBooking: null
};

const els = {
  alertBox: document.getElementById('alertBox'),
  step1: document.getElementById('step1'),
  step2: document.getElementById('step2'),
  step3: document.getElementById('step3'),
  stepDone: document.getElementById('stepDone'),
  serviceSearch: document.getElementById('serviceSearch'),
  servicesList: document.getElementById('servicesList'),
  toStep2Btn: document.getElementById('toStep2Btn'),
  backToStep1Btn: document.getElementById('backToStep1Btn'),
  selectedSummaryStep2: document.getElementById('selectedSummaryStep2'),
  weekMonthLabel: document.getElementById('weekMonthLabel'),
  weekDays: document.getElementById('weekDays'),
  prevWeekBtn: document.getElementById('prevWeekBtn'),
  nextWeekBtn: document.getElementById('nextWeekBtn'),
  slotsGrid: document.getElementById('slotsGrid'),
  toStep3Btn: document.getElementById('toStep3Btn'),
  backToStep2Btn: document.getElementById('backToStep2Btn'),
  selectedSummaryStep3: document.getElementById('selectedSummaryStep3'),
  bookingForm: document.getElementById('bookingForm'),
  clientName: document.getElementById('clientName'),
  clientPhone: document.getElementById('clientPhone'),
  phoneHint: document.getElementById('phoneHint'),
  lgpdConsent: document.getElementById('lgpdConsent'),
  submitBookingBtn: document.getElementById('submitBookingBtn'),
  confirmationBox: document.getElementById('confirmationBox'),
  whatsappBtn: document.getElementById('whatsappBtn'),
  newBookingBtn: document.getElementById('newBookingBtn')
};

function formatBRL(value) {
  return Number(value || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  });
}

function formatFromBRL(value) {
  return `A partir de ${formatBRL(value)}`;
}

function formatBrDate(ymd) {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd || '';
  const [y, m, d] = ymd.split('-');
  return `${d}/${m}/${y}`;
}

function normalizeText(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function onlyDigits(value) {
  return String(value || '').replace(/\D+/g, '');
}

function formatPhoneMask(value) {
  const d = onlyDigits(value).slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

function toYmd(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseYmd(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}

function getMondayOfWeek(date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function addDays(date, days) {
  const d = new Date(date.getTime());
  d.setDate(d.getDate() + days);
  return d;
}

function getEasterDate(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day, 12, 0, 0);
}

// Feriados nacionais + estaduais (RJ) + municipais (Petrópolis)
function getHolidayName(ymd) {
  const year = Number(ymd.slice(0, 4));
  const md = ymd.slice(5);

  const fixed = {
    '01-01': 'Confraternização Universal',
    '03-16': 'Aniversário de Petrópolis',
    '04-21': 'Tiradentes',
    '04-23': 'Dia de São Jorge (RJ)',
    '05-01': 'Dia do Trabalho',
    '06-29': 'São Pedro de Alcântara (Petrópolis)',
    '09-07': 'Independência do Brasil',
    '10-12': 'Nossa Senhora Aparecida',
    '11-02': 'Finados',
    '11-15': 'Proclamação da República',
    '11-20': 'Consciência Negra',
    '12-25': 'Natal'
  };
  if (fixed[md]) return fixed[md];

  const easter = getEasterDate(year);
  const movable = {
    [toYmd(addDays(easter, -48))]: 'Carnaval',
    [toYmd(addDays(easter, -47))]: 'Carnaval',
    [toYmd(addDays(easter, -2))]: 'Sexta-feira Santa',
    [toYmd(addDays(easter, 60))]: 'Corpus Christi'
  };
  return movable[ymd] || '';
}

function getScheduleForDate(ymd) {
  const holiday = getHolidayName(ymd);
  if (holiday) return { open: false, reason: `Feriado: ${holiday}` };

  const day = parseYmd(ymd).getDay();
  if (day === 0 || day === 1) {
    return { open: false, reason: 'O studio não funciona aos domingos e segundas.' };
  }
  if (day === 6) {
    return { open: true, start: '09:00', end: '12:30', stepMin: 30 };
  }
  return { open: true, start: '09:00', end: '20:00', stepMin: 30 };
}

function timeToMin(hm) {
  const [h, m] = hm.split(':').map(Number);
  return h * 60 + m;
}

function buildLocalSlots(schedule, durationMin) {
  const start = timeToMin(schedule.start);
  const end = timeToMin(schedule.end);
  const slots = [];
  for (let m = start; m + durationMin <= end; m += schedule.stepMin) {
    const hh = String(Math.floor(m / 60)).padStart(2, '0');
    const mm = String(m % 60).padStart(2, '0');
    slots.push(`${hh}:${mm}`);
  }
  return slots;
}

function isFormValid() {
  const nameOk = els.clientName.value.trim().length >= 2;
  const phoneDigits = onlyDigits(els.clientPhone.value);
  const phoneOk = phoneDigits.length === 10 || phoneDigits.length === 11;
  const consentOk = els.lgpdConsent.checked;
  return nameOk && phoneOk && consentOk;
}

function syncSubmitButton() {
  const valid = isFormValid();
  els.submitBookingBtn.disabled = !valid;
  const phoneDigits = onlyDigits(els.clientPhone.value);
  if (!phoneDigits) {
    els.phoneHint.textContent = 'Obrigatório: informe DDD + número (10 ou 11 dígitos).';
  } else if (phoneDigits.length !== 10 && phoneDigits.length !== 11) {
    els.phoneHint.textContent = 'Telefone incompleto. Use DDD + número (ex.: 24999998888).';
  } else {
    els.phoneHint.textContent = 'Telefone válido.';
  }
}

function showAlert(msg) {
  els.alertBox.textContent = msg;
  els.alertBox.classList.remove('hidden');
}

function hideAlert() {
  els.alertBox.textContent = '';
  els.alertBox.classList.add('hidden');
}

function setStep(stepNumber) {
  hideAlert();
  [els.step1, els.step2, els.step3, els.stepDone].forEach(el => el.classList.add('hidden'));
  if (stepNumber === 1) els.step1.classList.remove('hidden');
  if (stepNumber === 2) els.step2.classList.remove('hidden');
  if (stepNumber === 3) els.step3.classList.remove('hidden');
  if (stepNumber === 4) els.stepDone.classList.remove('hidden');

  document.querySelectorAll('[data-step-indicator]').forEach(el => {
    const n = Number(el.getAttribute('data-step-indicator'));
    el.classList.toggle('is-active', n === stepNumber || (stepNumber === 4 && n === 3));
  });

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderSummary(targetEl) {
  const s = state.selectedService;
  const parts = [
    `<strong>${s.nome}</strong> (${s.duracaoMin} min) — <strong>${formatFromBRL(s.precoAtual)}</strong>`
  ];
  if (state.selectedDate) parts.push(`Data: <strong>${formatBrDate(state.selectedDate)}</strong>`);
  if (state.selectedSlot) parts.push(`Horário: <strong>${state.selectedSlot}</strong>`);
  targetEl.innerHTML = parts.join(' • ');
}

function renderWeekCalendar() {
  const monday = parseYmd(state.weekStart);
  const todayYmd = toYmd(new Date());
  const currentMondayYmd = toYmd(getMondayOfWeek(new Date()));

  els.weekMonthLabel.textContent = monday.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  els.prevWeekBtn.disabled = state.weekStart <= currentMondayYmd;

  const labels = ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB', 'DOM'];
  els.weekDays.innerHTML = '';

  for (let i = 0; i < 7; i++) {
    const d = addDays(monday, i);
    const ymd = toYmd(d);
    const sched = getScheduleForDate(ymd);
    const isPast = ymd < todayYmd;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'day-card';
    if (ymd === state.selectedDate) btn.classList.add('is-selected');
    if (!sched.open) btn.classList.add('is-closed');
    if (isPast) btn.disabled = true;

    btn.innerHTML = `
      <span class="day-weekday">${labels[i]}</span>
      <span class="day-number">${d.getDate()}</span>
    `;

    btn.addEventListener('click', () => {
      state.selectedDate = ymd;
      renderSummary(els.selectedSummaryStep2);
      renderWeekCalendar();
      loadSlotsForDate(ymd);
    });

    els.weekDays.appendChild(btn);
  }
}

function goToStep2() {
  if (!state.selectedService) return;
  const today = new Date();
  const todayYmd = toYmd(today);
  if (!state.selectedDate || state.selectedDate < todayYmd) {
    state.selectedDate = todayYmd;
  }
  state.weekStart = toYmd(getMondayOfWeek(parseYmd(state.selectedDate)));
  renderSummary(els.selectedSummaryStep2);
  setStep(2);
  renderWeekCalendar();
  loadSlotsForDate(state.selectedDate);
}

function renderServices(filterText = '') {
  const query = normalizeText(filterText.trim());
  const filtered = state.services.filter(srv =>
    normalizeText(srv.nome).includes(query)
  );

  if (!filtered.length) {
    els.servicesList.innerHTML = '<p class="muted">Nenhum procedimento encontrado para essa pesquisa.</p>';
    return;
  }

  els.servicesList.innerHTML = '';
  filtered.forEach(srv => {
    const isSelected = Boolean(state.selectedService && state.selectedService.id === srv.id);

    const card = document.createElement('div');
    card.className = 'service-item';
    if (isSelected) card.classList.add('is-selected');
    card.setAttribute('role', 'button');
    card.tabIndex = 0;

    card.innerHTML = `
      <div class="service-info">
        <span class="service-name">${srv.nome}</span>
        <span class="service-meta">Duração estimada: ${srv.duracaoMin} min</span>
      </div>
      <div class="service-right">
        <span class="service-price">${formatFromBRL(srv.precoAtual)}</span>
        ${isSelected ? '<button type="button" class="service-confirm-btn">Confirmar →</button>' : ''}
      </div>
    `;

    card.addEventListener('click', () => {
      state.selectedService = srv;
      state.selectedSlot = '';
      els.toStep3Btn.disabled = true;
      els.toStep2Btn.disabled = false;
      renderServices(els.serviceSearch ? els.serviceSearch.value : '');
    });

    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        card.click();
      }
    });

    const confirmBtn = card.querySelector('.service-confirm-btn');
    if (confirmBtn) {
      confirmBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        goToStep2();
      });
    }

    els.servicesList.appendChild(card);
  });
}

async function loadServices() {
  try {
    const res = await fetch(`${API_URL}?acao=servicos_publico`);
    const data = await res.json();
    if (!data.ok) throw new Error(data.message || 'Falha ao carregar serviços.');

    state.services = data.servicos || [];
    if (!state.services.length) {
      els.servicesList.innerHTML = '<p class="muted">Nenhum procedimento disponível no momento.</p>';
      return;
    }

    renderServices(els.serviceSearch ? els.serviceSearch.value : '');
  } catch (err) {
    showAlert('Não foi possível carregar os procedimentos agora.');
  }
}

async function loadSlotsForDate(dateStr) {
  state.selectedSlot = '';
  els.toStep3Btn.disabled = true;

  const sched = getScheduleForDate(dateStr);
  if (!sched.open) {
    els.slotsGrid.innerHTML = `<p class="muted">${sched.reason}</p>`;
    return;
  }

  els.slotsGrid.innerHTML = '<p class="muted">Buscando horários livres...</p>';

  const durationMin = Number(state.selectedService.duracaoMin || 60);
  let slots = buildLocalSlots(sched, durationMin);

  try {
    const url = `${API_URL}?acao=horarios_disponiveis&data=${encodeURIComponent(dateStr)}&duracaoMin=${encodeURIComponent(durationMin)}`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.ok && Array.isArray(data.slotsLivres) && data.slotsLivres.length) {
      const apiSet = new Set(data.slotsLivres);
      slots = slots.filter(s => apiSet.has(s));
    }
  } catch (err) {
    // Mantém os horários padrão da regra caso a consulta falhe
  }

  if (!slots.length) {
    els.slotsGrid.innerHTML = '<p class="muted">Sem horários livres nesta data.</p>';
    return;
  }

  els.slotsGrid.innerHTML = '';
  slots.forEach(slot => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'slot-btn';
    btn.textContent = slot;
    btn.addEventListener('click', () => {
      state.selectedSlot = slot;
      document.querySelectorAll('.slot-btn').forEach(b => b.classList.remove('is-selected'));
      btn.classList.add('is-selected');
      els.toStep3Btn.disabled = false;
    });
    els.slotsGrid.appendChild(btn);
  });
}

if (els.serviceSearch) {
  els.serviceSearch.addEventListener('input', () => {
    renderServices(els.serviceSearch.value);
  });
}

els.toStep2Btn.addEventListener('click', goToStep2);
els.backToStep1Btn.addEventListener('click', () => setStep(1));

els.prevWeekBtn.addEventListener('click', () => {
  const prev = addDays(parseYmd(state.weekStart), -7);
  state.weekStart = toYmd(prev);
  renderWeekCalendar();
});

els.nextWeekBtn.addEventListener('click', () => {
  const next = addDays(parseYmd(state.weekStart), 7);
  state.weekStart = toYmd(next);
  renderWeekCalendar();
});

els.toStep3Btn.addEventListener('click', () => {
  if (!state.selectedService || !state.selectedDate || !state.selectedSlot) return;
  renderSummary(els.selectedSummaryStep3);
  syncSubmitButton();
  setStep(3);
});

els.backToStep2Btn.addEventListener('click', () => setStep(2));

els.clientName.addEventListener('input', syncSubmitButton);
els.clientPhone.addEventListener('input', () => {
  els.clientPhone.value = formatPhoneMask(els.clientPhone.value);
  syncSubmitButton();
});
els.lgpdConsent.addEventListener('change', syncSubmitButton);

els.bookingForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  hideAlert();
  syncSubmitButton();

  if (!isFormValid()) {
    showAlert('Preencha nome completo, telefone válido (DDD + número) e aceite o consentimento.');
    return;
  }

  els.submitBookingBtn.disabled = true;
  els.submitBookingBtn.textContent = 'Confirmando...';

  try {
    const payload = {
      acao: 'criar_agendamento',
      servicoId: state.selectedService.id,
      data: state.selectedDate,
      horario: state.selectedSlot,
      nome: els.clientName.value.trim(),
      telefone: onlyDigits(els.clientPhone.value),
      consentimentoLgpd: true
    };

    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });

    const data = await res.json();
    if (!data.ok) {
      if (data.code === 'SLOT_UNAVAILABLE') {
        showAlert(data.message);
        setStep(2);
        loadSlotsForDate(state.selectedDate);
        return;
      }
      throw new Error(data.message || 'Não foi possível concluir o agendamento.');
    }

    state.lastBooking = {
      protocolo: data.protocolo,
      resumo: data.resumo,
      nome: payload.nome
    };

    const dataExibicao = formatBrDate(data.resumo.data);

    els.confirmationBox.innerHTML = `
      <div><strong>Protocolo:</strong> ${data.protocolo}</div>
      <div><strong>Cliente:</strong> ${payload.nome}</div>
      <div><strong>Procedimento:</strong> ${data.resumo.procedimento}</div>
      <div><strong>Data e horário:</strong> ${dataExibicao} às ${data.resumo.horario}</div>
      <div><strong>Valor:</strong> ${formatFromBRL(data.resumo.valor)}</div>
    `;

    if (STUDIO_WHATSAPP) {
      const msg = encodeURIComponent(
        `Olá! Confirmei meu agendamento (${data.protocolo}): ${data.resumo.procedimento} em ${dataExibicao} às ${data.resumo.horario}. Nome: ${payload.nome}.`
      );
      els.whatsappBtn.href = `https://wa.me/${STUDIO_WHATSAPP}?text=${msg}`;
      els.whatsappBtn.classList.remove('hidden');
    } else {
      els.whatsappBtn.classList.add('hidden');
    }

    setStep(4);
  } catch (err) {
    showAlert(err.message || 'Erro ao enviar agendamento.');
  } finally {
    els.submitBookingBtn.textContent = 'Confirmar agendamento';
    syncSubmitButton();
  }
});

els.newBookingBtn.addEventListener('click', () => {
  state.selectedSlot = '';
  els.bookingForm.reset();
  if (els.serviceSearch) els.serviceSearch.value = '';
  syncSubmitButton();
  setStep(1);
  loadServices();
});

syncSubmitButton();
loadServices();
