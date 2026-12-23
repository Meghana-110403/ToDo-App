const $ = id => document.getElementById(id);

const taskInput = $("taskInput");
const taskError = $("taskError");
const taskList = $("taskList");
const searchInput = $("search");
const sortSelect = $("sort");
const categoryFilter = $("categoryFilter");
const page = $("page");
const container = $("container");
const themeSelect = $("theme");
const animationsSwitch = $("animations");
const editDialog = $("editDialog");
const toast = $("toast");
const filterButtons = document.querySelectorAll(".filter-buttons button");

const PRIORITIES = { high: "High", medium: "Medium", low: "Low" };
const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };
const CATEGORIES = { work: "Work", study: "Study", personal: "Personal" };
const UNDO_TIME = 6000;

// Tasks saved by older versions are missing some of these fields
let tasks = (JSON.parse(localStorage.getItem("tasks")) || []).map(task => ({
    priority: "medium",
    category: "",
    due: "",
    subtasks: [],
    ...task
}));
let currentFilter = "all";
let editingId = null;
let undoAction = null;
let toastTimer;
let drag = null;
const openSubtasks = new Set();
const subtaskDrafts = {};

/* ---------- Helpers ---------- */

function saveTasks(){
    localStorage.setItem("tasks", JSON.stringify(tasks));
}

// Local date as YYYY-MM-DD, the same format a date input uses
function today(){
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${now.getFullYear()}-${month}-${day}`;
}

function formatDue(due){
    return new Date(due + "T00:00").toLocaleDateString(undefined, {
        day: "numeric", month: "short", year: "numeric"
    });
}

// textContent (not innerHTML) keeps task text as plain text
function createElement(tag, className, text){
    const element = document.createElement(tag);
    if(className) element.className = className;
    if(text) element.textContent = text;
    return element;
}

function getCard(id){
    return taskList.querySelector(`[data-id="${id}"]`);
}

/* ---------- Actions ---------- */

function addTask(){
    const text = taskInput.value.trim();
    if(text === ""){
        taskError.textContent = "Please enter a task.";
        taskInput.focus();
        return;
    }
    const task = {
        id: Date.now(),
        text,
        completed: false,
        date: new Date().toLocaleString(),
        priority: $("priorityInput").value,
        category: $("categoryInput").value,
        due: $("dueInput").value,
        subtasks: []
    };
    tasks.unshift(task);
    saveTasks();
    $("addForm").reset();
    taskError.textContent = "";
    taskInput.focus();
    renderTasks(task.id);
}

function toggleTask(id){
    tasks = tasks.map(task =>
        task.id === id ? { ...task, completed: !task.completed } : task
    );
    saveTasks();
    renderTasks();
    // The list was rebuilt, so give keyboard users their place back
    getCard(id)?.querySelector(".left input").focus();

    const justCompleted = tasks.find(task => task.id === id).completed;
    if(justCompleted && tasks.every(task => task.completed)) launchConfetti();
}

function removeTasks(shouldRemove, message){
    // Remember each position so undo puts tasks back where they were
    const removed = tasks
        .map((task, index) => ({ task, index }))
        .filter(item => shouldRemove(item.task));
    tasks = tasks.filter(task => !shouldRemove(task));
    saveTasks();
    renderTasks();
    showToast(message, () => {
        removed.forEach(item => tasks.splice(item.index, 0, item.task));
    });
}

function undo(){
    undoAction();
    saveTasks();
    renderTasks();
    hideToast();
}

function showToast(message, onUndo){
    clearTimeout(toastTimer);
    undoAction = onUndo;
    $("toastText").textContent = message;
    toast.hidden = false;
    toastTimer = setTimeout(hideToast, UNDO_TIME);
}

function hideToast(){
    clearTimeout(toastTimer);
    toast.hidden = true;
}

function openEdit(task){
    editingId = task.id;
    $("editText").value = task.text;
    $("editPriority").value = task.priority;
    $("editCategory").value = task.category;
    $("editDue").value = task.due;
    $("editError").textContent = "";
    editDialog.showModal();
}

function saveEdit(){
    const text = $("editText").value.trim();
    if(text === ""){
        $("editError").textContent = "The task can't be empty.";
        $("editText").focus();
        return;
    }
    const changes = {
        text,
        priority: $("editPriority").value,
        category: $("editCategory").value,
        due: $("editDue").value
    };
    tasks = tasks.map(task => task.id === editingId ? { ...task, ...changes } : task);
    saveTasks();
    editDialog.close();
    renderTasks();
}

/* ---------- Subtasks ---------- */

// "change" receives the task's subtasks and returns the new list
function updateSubtasks(taskId, change){
    tasks = tasks.map(task =>
        task.id === taskId ? { ...task, subtasks: change(task.subtasks) } : task
    );
}

function addSubtask(taskId, text){
    if(text !== ""){
        const subtask = { id: Date.now(), text, completed: false };
        updateSubtasks(taskId, subtasks => [...subtasks, subtask]);
        delete subtaskDrafts[taskId];
        saveTasks();
        renderTasks();
    }
    getCard(taskId)?.querySelector(".subtask-form input").focus();
}

function toggleSubtask(taskId, subtaskId){
    updateSubtasks(taskId, subtasks => subtasks.map(subtask =>
        subtask.id === subtaskId ? { ...subtask, completed: !subtask.completed } : subtask
    ));
    saveTasks();
    renderTasks();
    getCard(taskId)?.querySelector(`[data-subtask="${subtaskId}"]`).focus();
}

function removeSubtask(taskId, subtask, index){
    updateSubtasks(taskId, subtasks => subtasks.filter(item => item.id !== subtask.id));
    saveTasks();
    renderTasks();
    getCard(taskId)?.querySelector(".subtask-form input").focus();
    showToast("Subtask deleted", () =>
        updateSubtasks(taskId, subtasks => subtasks.toSpliced(index, 0, subtask))
    );
}

/* ---------- Reordering ---------- */

function getShownIds(){
    return [...taskList.children].map(card => Number(card.dataset.id));
}

// Saves the order on screen. Tasks hidden by a filter keep their places.
function saveOrder(shownIds){
    const reordered = shownIds.map(id => tasks.find(task => task.id === id));
    tasks = [...tasks]
        .sort(compareTasks)
        .map(task => shownIds.includes(task.id) ? reordered.shift() : task);
    sortSelect.value = "manual";
    localStorage.setItem("sort", "manual");
    saveTasks();
    renderTasks();
}

function listScrolls(){
    return getComputedStyle(taskList).overflowY === "auto" &&
        taskList.scrollHeight > taskList.clientHeight;
}

function startDrag(event, card){
    if(event.button !== 0 || drag) return;
    drag = { card, y: event.clientY, pointerId: event.pointerId, startIds: getShownIds() };
    card.classList.add("dragging");
    document.body.classList.add("is-dragging");
    requestAnimationFrame(updateDrag);
}

// Runs every frame, so the page keeps scrolling while the pointer rests at an edge
function updateDrag(){
    if(!drag) return;
    const { card, y } = drag;
    const middle = element => {
        const box = element.getBoundingClientRect();
        return box.top + box.height / 2;
    };
    // Scroll the list if it has its own scrollbar, otherwise the page
    const inner = listScrolls();
    const box = taskList.getBoundingClientRect();
    const scroller = inner ? taskList : window;
    if(y < (inner ? box.top : 0) + 40) scroller.scrollBy(0, -10);
    if(y > (inner ? box.bottom : window.innerHeight) - 40) scroller.scrollBy(0, 10);

    // Move the neighbours around the dragged card
    while(card.previousElementSibling && middle(card.previousElementSibling) > y){
        card.after(card.previousElementSibling);
    }
    while(card.nextElementSibling && middle(card.nextElementSibling) < y){
        card.before(card.nextElementSibling);
    }
    requestAnimationFrame(updateDrag);
}

function endDrag(event){
    if(!drag || event.pointerId !== drag.pointerId) return;
    const { card, startIds } = drag;
    drag = null;
    card.classList.remove("dragging");
    document.body.classList.remove("is-dragging");

    if(event.type === "pointercancel"){
        renderTasks();
        return;
    }
    const ids = getShownIds();
    if(ids.join() !== startIds.join()) saveOrder(ids);
}

function moveWithKeys(event, task){
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if(!step) return;
    event.preventDefault();
    const ids = getShownIds();
    const from = ids.indexOf(task.id);
    const to = from + step;
    if(to < 0 || to >= ids.length) return;
    [ids[from], ids[to]] = [ids[to], ids[from]];
    saveOrder(ids);
    getCard(task.id).querySelector(".handle").focus();
    $("moveStatus").textContent = `${task.text} moved to position ${to + 1} of ${ids.length}`;
}

/* ---------- Confetti ---------- */

function launchConfetti(){
    if(!animationsSwitch.checked) return;
    const mainColor = getComputedStyle(document.documentElement).getPropertyValue("--main");
    const colors = [mainColor, "#FF7A9C", "#FFC93C", "#4FB3D9", "#6CC59A"];
    const confetti = createElement("div", "confetti");
    confetti.setAttribute("aria-hidden", "true");
    document.body.append(confetti);

    for(let i = 0; i < 100; i++){
        const piece = createElement("i");
        piece.style.left = Math.random() * 100 + "%";
        piece.style.background = colors[i % colors.length];
        confetti.append(piece);
        const drift = Math.random() * 200 - 100;
        const spin = Math.random() * 1080 - 540;
        piece.animate([
            { transform: "translate(0, -20px) rotate(0deg)" },
            { transform: `translate(${drift}px, 105vh) rotate(${spin}deg)` }
        ], {
            duration: 1800 + Math.random() * 1400,
            delay: Math.random() * 500,
            easing: "cubic-bezier(.3,.2,.7,1)",
            fill: "both"
        });
    }
    setTimeout(() => confetti.remove(), 4000);
}

/* ---------- Display ---------- */

function updateStats(){
    const total = tasks.length;
    const completed = tasks.filter(task => task.completed).length;
    $("total").textContent = total;
    $("completed").textContent = completed;
    $("pending").textContent = total - completed;
    $("progressText").textContent = `${completed} of ${total} done`;
    $("progressBar").style.width = (total === 0 ? 0 : completed / total * 100) + "%";
    $("clearCompleted").disabled = completed === 0;
}

function compareTasks(a, b){
    // "My order" is simply the order of the tasks array
    if(sortSelect.value === "manual") return 0;
    if(sortSelect.value === "old") return a.id - b.id;
    if(sortSelect.value === "priority"){
        return PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || b.id - a.id;
    }
    if(sortSelect.value === "due"){
        // Tasks without a due date go last
        return (a.due || "9999").localeCompare(b.due || "9999") || b.id - a.id;
    }
    return b.id - a.id;
}

function getVisibleTasks(){
    const searchValue = searchInput.value.trim().toLowerCase();
    return tasks
        .filter(task =>
            task.text.toLowerCase().includes(searchValue) &&
            (categoryFilter.value === "all" || task.category === categoryFilter.value) &&
            (currentFilter === "all" || task.completed === (currentFilter === "completed"))
        )
        .sort(compareTasks);
}

function createSubtasks(task){
    const done = task.subtasks.filter(subtask => subtask.completed).length;
    const section = createElement("details", "subtasks");
    section.open = openSubtasks.has(task.id);
    section.addEventListener("toggle", () => {
        section.open ? openSubtasks.add(task.id) : openSubtasks.delete(task.id);
    });
    section.append(createElement("summary", "", task.subtasks.length === 0
        ? "Add subtasks"
        : `Subtasks: ${done} of ${task.subtasks.length} done`
    ));

    const list = createElement("ul");
    task.subtasks.forEach((subtask, index) => {
        const item = createElement("li", subtask.completed ? "subtask-done" : "");
        const label = createElement("label");
        const checkbox = createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = subtask.completed;
        checkbox.dataset.subtask = subtask.id;
        checkbox.addEventListener("change", () => toggleSubtask(task.id, subtask.id));
        label.append(checkbox, createElement("span", "", subtask.text));

        const removeBtn = createElement("button", "remove", "×");
        removeBtn.setAttribute("aria-label", `Delete subtask ${subtask.text}`);
        removeBtn.addEventListener("click", () => removeSubtask(task.id, subtask, index));
        item.append(label, removeBtn);
        list.append(item);
    });

    const form = createElement("form", "subtask-form");
    const input = createElement("input");
    input.type = "text";
    input.placeholder = "New subtask";
    input.setAttribute("aria-label", `New subtask for ${task.text}`);
    input.value = subtaskDrafts[task.id] || "";
    input.addEventListener("input", () => subtaskDrafts[task.id] = input.value);
    form.append(input, createElement("button", "secondary", "Add"));
    form.addEventListener("submit", event => {
        event.preventDefault();
        addSubtask(task.id, input.value.trim());
    });

    section.append(list, form);
    return section;
}

function createCard(task){
    const card = createElement("article", `card ${task.priority}`);
    card.dataset.id = task.id;
    card.classList.toggle("done", task.completed);

    const label = createElement("label", "left");
    const checkbox = createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = task.completed;
    checkbox.addEventListener("change", () => toggleTask(task.id));
    label.append(checkbox, createElement("span", "task-text", task.text));

    const details = createElement("div", "details");
    details.append(createElement("span", "tag", `${PRIORITIES[task.priority]} priority`));
    if(task.category){
        details.append(createElement("span", `tag ${task.category}`, CATEGORIES[task.category]));
    }
    if(task.due){
        const overdue = !task.completed && task.due < today();
        details.append(createElement(
            "span",
            overdue ? "tag overdue" : "tag",
            `${overdue ? "Overdue" : "Due"}: ${formatDue(task.due)}`
        ));
    }
    details.append(createElement("span", "date", `Added ${task.date}`));

    const info = createElement("div", "info");
    info.append(label, details, createSubtasks(task));

    const handle = createElement("button", "handle");
    handle.title = "Drag to reorder";
    handle.setAttribute("aria-label", `Reorder ${task.text}. Use the up and down arrow keys.`);
    handle.addEventListener("pointerdown", event => startDrag(event, card));
    handle.addEventListener("keydown", event => moveWithKeys(event, task));

    const editBtn = createElement("button", "secondary", "Edit");
    editBtn.setAttribute("aria-label", `Edit ${task.text}`);
    editBtn.addEventListener("click", () => openEdit(task));

    const deleteBtn = createElement("button", "delete", "Delete");
    deleteBtn.setAttribute("aria-label", `Delete ${task.text}`);
    deleteBtn.addEventListener("click", () =>
        removeTasks(item => item.id === task.id, "Task deleted")
    );

    const actions = createElement("div", "actions");
    actions.append(editBtn, deleteBtn);
    card.append(handle, info, actions);
    return card;
}

// Two columns when there are tasks, one centered column when there are none
function updateLayout(){
    const hasTasks = tasks.length > 0;
    if(page.classList.contains("has-tasks") === hasTasks) return;
    const oldLeft = container.getBoundingClientRect().left;
    page.classList.toggle("has-tasks", hasTasks);
    const distance = oldLeft - container.getBoundingClientRect().left;
    if(distance !== 0 && animationsSwitch.checked){
        container.animate(
            [{ transform: `translateX(${distance}px)` }, { transform: "none" }],
            { duration: 400, easing: "ease-out" }
        );
    }
}

function renderTasks(newId){
    updateLayout();
    const visibleTasks = getVisibleTasks();
    taskList.replaceChildren(...visibleTasks.map(task => {
        const card = createCard(task);
        card.classList.toggle("new", task.id === newId);
        return card;
    }));
    if(newId && listScrolls()) getCard(newId)?.scrollIntoView({ block: "nearest" });
    $("emptyMessage").hidden = visibleTasks.length > 0;
    $("emptyMessage").textContent = tasks.length === 0
        ? "No tasks yet. Add your first one above."
        : "No matching tasks.";
    updateStats();
}

/* ---------- Events ---------- */

$("addForm").addEventListener("submit", event => {
    event.preventDefault();
    addTask();
});
taskInput.addEventListener("input", () => taskError.textContent = "");

$("editForm").addEventListener("submit", event => {
    event.preventDefault();
    saveEdit();
});
$("cancelEdit").addEventListener("click", () => editDialog.close());

searchInput.addEventListener("input", () => renderTasks());
sortSelect.value = localStorage.getItem("sort") || "new";
sortSelect.addEventListener("change", () => {
    localStorage.setItem("sort", sortSelect.value);
    renderTasks();
});
categoryFilter.addEventListener("change", () => renderTasks());

filterButtons.forEach(button => {
    button.addEventListener("click", () => {
        currentFilter = button.dataset.filter;
        filterButtons.forEach(btn => {
            btn.classList.toggle("active", btn === button);
            btn.setAttribute("aria-pressed", btn === button);
        });
        renderTasks();
    });
});

$("clearCompleted").addEventListener("click", () =>
    removeTasks(task => task.completed, "Completed tasks cleared")
);
$("undoBtn").addEventListener("click", undo);

document.addEventListener("pointermove", event => {
    if(drag && event.pointerId === drag.pointerId) drag.y = event.clientY;
});
document.addEventListener("pointerup", endDrag);
document.addEventListener("pointercancel", endDrag);

themeSelect.value = document.documentElement.dataset.theme;
themeSelect.addEventListener("change", () => {
    document.documentElement.dataset.theme = themeSelect.value;
    localStorage.setItem("theme", themeSelect.value);
});

animationsSwitch.checked = document.documentElement.dataset.animations === "on";
animationsSwitch.addEventListener("change", () => {
    const setting = animationsSwitch.checked ? "on" : "off";
    document.documentElement.dataset.animations = setting;
    localStorage.setItem("animations", setting);
    if(setting === "off") document.querySelector(".confetti")?.remove();
});

// Set the starting layout here so it doesn't slide when the page opens
page.classList.toggle("has-tasks", tasks.length > 0);
renderTasks();
