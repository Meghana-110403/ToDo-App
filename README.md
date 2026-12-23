# To-Do App

A colorful to-do app that runs in the browser. Add tasks with priorities, categories and due dates, break them into subtasks, and drag them into the order you want. Built with plain HTML, CSS and JavaScript as a frontend capstone project.

**[Try the live app](https://meghana-110403.github.io/ToDo-App/)**

![To-Do App showing the task form on the left and a list of tasks on the right](screenshot.png)

## Features

**Tasks**
- Add, edit, complete and delete tasks
- Set a priority (high, medium or low), shown by the card color
- Add a category (Work, Study or Personal) and a due date, with overdue tasks marked in red
- Break a task into subtasks and see how many are done
- Undo a delete within 6 seconds

**Finding and ordering**
- Search tasks, and filter by status or category
- Sort by newest, oldest, priority or due date
- Drag tasks into your own order, or move them with the arrow keys

**Look and feel**
- Five soft color themes: Lavender Candy, Sage Garden, Peach Sunset, Ocean Mist and Berry Milk
- Task counts and a progress bar
- Confetti when every task is done
- A switch to turn all animations off
- A layout that adapts to desktop and phone screens

## Getting started

You can use the [live app](https://meghana-110403.github.io/ToDo-App/) right away. To run your own copy, there is nothing to install or build:

1. Download or clone this repository.
2. Open `index.html` in a modern browser.

The Nunito font loads from Google Fonts. Without an internet connection, the app still works and uses a system font.

## How to use it

| To do this | Do this |
|---|---|
| Add a task | Type it, choose any details, then press Enter or **Add** |
| Reorder tasks | Drag the dots on the left of a task, or select them and press the up or down arrow key |
| Add a subtask | Open **Add subtasks** on a task, type a step and press Enter |
| Remove finished tasks | Press **Clear completed** |
| Change the colors | Pick a theme from the **Theme** menu |

## Where your data is stored

Tasks and settings are saved in your browser's local storage. They stay on your device and are still there after a refresh, but they don't sync between browsers or devices. Clearing your browser's site data deletes them.

## Project structure

```
├── index.html      Page structure
├── style.css       Themes, layout and animations
├── script.js       Tasks, subtasks, filters, dragging and saving
└── screenshot.png  Image used in this README
```

## Changing the themes

Each theme is a small set of color variables at the top of `style.css`:

```css
[data-theme="ocean"]{
    --bg: #ECF4FA;      /* page background */
    --main: #3A6EA5;    /* buttons and highlights */
    --high: #FFDCD2;    /* high priority cards */
    --medium: #CDEDE3;  /* medium priority cards */
    --low: #C9E4F5;     /* low priority cards */
    --text: #1F3044;    /* text */
}
```

To add a theme, copy one of these blocks, give it a new name, and add a matching `<option>` to the Theme menu in `index.html`.
