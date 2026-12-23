const state = { students: [], attendance: [], marks: [] };
const $ = (selector) => document.querySelector(selector);
const today = new Date().toISOString().slice(0, 10);

async function loadData() {
  for (const resource of Object.keys(state)) {
    const response = await fetch(`/api/${resource}`);
    state[resource] = await response.json();
  }
  renderAll();
}

function studentName(id) {
  return state.students.find((student) => student.id === id)?.name || "Unknown student";
}
function emptyRow(message, columns) { return `<tr><td colspan="${columns}" class="empty">${message}</td></tr>`; }
function renderAll() {
  const present = state.attendance.filter((row) => row.status === "Present").length;
  $("#student-count").textContent = state.students.length;
  $("#marks-count").textContent = state.marks.length;
  $("#attendance-rate").textContent = state.attendance.length ? `${Math.round(present / state.attendance.length * 100)}%` : "0%";
  $("#students-table").innerHTML = state.students.length ? state.students.map((row) => `<tr><td><b>${row.name}</b></td><td>${row.course}</td><td>${row.year}</td><td>${row.email}</td><td>${row.joined_on}</td></tr>`).join("") : emptyRow("No students yet. Add your first student.", 5);
  $("#attendance-table").innerHTML = state.attendance.length ? state.attendance.slice().reverse().map((row) => `<tr><td><b>${studentName(row.student_id)}</b></td><td>${row.date}</td><td class="status ${row.status.toLowerCase()}">${row.status}</td></tr>`).join("") : emptyRow("No attendance records yet.", 3);
  $("#marks-table").innerHTML = state.marks.length ? state.marks.slice().reverse().map((row) => { const percentage = Math.round(Number(row.score) / Number(row.max_score) * 100); return `<tr><td><b>${studentName(row.student_id)}</b></td><td>${row.subject}</td><td>${row.exam}</td><td>${row.score} / ${row.max_score}</td><td><b>${percentage}%</b></td></tr>`; }).join("") : emptyRow("No marks recorded yet.", 5);
}

function showForm(type) {
  const configs = {
    student: { title: "Add student", fields: [['name', 'Full name', 'text'], ['email', 'Email address', 'email'], ['course', 'Course / class', 'text'], ['year', 'Year', 'text'], ['joined_on', 'Joined on', 'date']] },
    attendance: { title: "Log attendance", fields: [['student_id', 'Student', 'student'], ['date', 'Date', 'date'], ['status', 'Status', 'status']] },
    marks: { title: "Add marks", fields: [['student_id', 'Student', 'student'], ['subject', 'Subject', 'text'], ['exam', 'Exam name', 'text'], ['score', 'Score', 'number'], ['max_score', 'Maximum score', 'number']] }
  };
  const config = configs[type];
  $("#modal-title").textContent = config.title;
  $("#form-message").textContent = "";
  $("#record-form").dataset.resource = type === "student" ? "students" : type;
  $("#record-form").innerHTML = config.fields.map(([name, label, inputType]) => {
    if (inputType === "student") return `<label>${label}<select name="${name}" required>${state.students.map((student) => `<option value="${student.id}">${student.name}</option>`).join("")}</select></label>`;
    if (inputType === "status") return `<label>${label}<select name="${name}" required><option>Present</option><option>Absent</option></select></label>`;
    return `<label>${label}<input name="${name}" type="${inputType}" ${name === "date" ? `value="${today}"` : ""} required></label>`;
  }).join("") + `<button class="primary" type="submit">Save record</button>`;
  $("#modal").classList.add("open");
}

document.addEventListener("click", (event) => {
  const nav = event.target.closest(".nav-link");
  if (nav) { document.querySelectorAll(".nav-link").forEach((item) => item.classList.remove("active")); nav.classList.add("active"); document.querySelectorAll(".view").forEach((view) => view.classList.remove("active-view")); $(`#${nav.dataset.view}`).classList.add("active-view"); $("#page-title").textContent = nav.dataset.view === "overview" ? "Good morning, teacher." : nav.textContent.trim(); }
  const openButton = event.target.closest("[data-open]");
  if (openButton) showForm(openButton.dataset.open.replace("-form", ""));
  if (event.target.id === "close-modal" || event.target.id === "modal") $("#modal").classList.remove("open");
});

$("#record-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const resource = event.currentTarget.dataset.resource;
  const payload = Object.fromEntries(new FormData(event.currentTarget));
  const response = await fetch(`/api/${resource}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  if (!response.ok) { $("#form-message").textContent = (await response.json()).error; return; }
  $("#modal").classList.remove("open");
  await loadData();
});

$("#today").textContent = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
loadData();
