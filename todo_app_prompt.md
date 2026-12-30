# Full-Stack To-Do List Web Application - Build Prompt

## Project Overview
Build a simple, daily-useable to-do list web application where users can:
- Add tasks for the day
- Mark tasks as complete
- Delete completed tasks
- View their daily schedule/progress
- Automatic daily reset (tasks clear each day, with optional archive)

---

## Core Features Required

### 1. Frontend (User Interface)
- **Clean, minimalist design** - easy to use on mobile and desktop
- **Task Input Field** - add new tasks with a single input
- **Task List Display** - show all tasks for today
- **Mark Complete Checkbox** - click to mark task as done (visual change: strikethrough, fade, or highlight)
- **Delete Button** - remove tasks from the list
- **Daily Progress Counter** - show "X of Y tasks completed"
- **Clear All/Reset Button** - reset for next day
- **Date Display** - show today's date clearly at the top

### 2. Backend (Server Logic)
- **API Endpoints:**
  - `POST /api/tasks` - create a new task
  - `GET /api/tasks` - retrieve all tasks for today
  - `PUT /api/tasks/:id` - update task (mark complete/incomplete)
  - `DELETE /api/tasks/:id` - delete a task
  - `DELETE /api/tasks` - clear all tasks (daily reset)

### 3. Database Schema
```
Tasks Table:
- id (unique identifier)
- title (task description)
- completed (boolean - true/false)
- createdDate (date created)
- completedDate (date completed, null if not done)
- userId (if multi-user, optional for now)
```

### 4. Daily Schedule Conversion Feature
- **Automatically detect date change** - when user opens app on a new day, previous tasks move to archive/history
- **Show daily summary** - "Yesterday: completed 7/10 tasks"
- **Optional weekly view** - see completion stats for the week
- **Local storage fallback** - save tasks locally if no backend available

---

## Tech Stack Recommendations

### Option 1: React + Node.js + MongoDB (Recommended for learning)
- **Frontend:** React with hooks (useState, useEffect)
- **Backend:** Node.js + Express
- **Database:** MongoDB
- **Styling:** Tailwind CSS or plain CSS

### Option 2: Vue + Python + SQLite (Lightweight)
- **Frontend:** Vue.js
- **Backend:** Python Flask/FastAPI
- **Database:** SQLite
- **Styling:** Bootstrap or Tailwind CSS

### Option 3: Vanilla JS + JSON (Simplest, local-first)
- **Frontend:** Plain HTML/CSS/JavaScript
- **Backend:** None (use localStorage)
- **Database:** Browser's localStorage
- **Perfect for:** Quick prototype, learning fundamentals

---

## User Flow

1. **User opens the app**
   - See today's date at the top
   - View list of today's tasks (or empty if new day)
   - See completion progress (0/0 tasks)

2. **User adds a task**
   - Type task name in input field
   - Press Enter or click "Add" button
   - Task appears in the list

3. **User marks task complete**
   - Click checkbox next to task
   - Task gets strikethrough styling
   - Progress counter updates (1/5 tasks)

4. **User deletes a task**
   - Click delete/trash icon
   - Task disappears from list

5. **User reviews daily progress**
   - See "5 of 8 tasks completed" at the top
   - Can see weekly history if available

6. **Next day arrives**
   - App detects date change
   - Previous day's tasks archived
   - Start fresh with empty list
   - See yesterday's completion rate

---

## Design Requirements

### Mobile-First
- Full-screen input field
- Large touch-friendly buttons
- Responsive layout

### Visual Indicators
- ✅ Completed tasks: strikethrough + faded text
- ❌ Uncompleted tasks: bold, prominent
- 🎯 Progress bar showing % completed

### Color Scheme (Simple)
- Background: Light gray or white
- Completed tasks: Light green or gray
- Active tasks: Dark text
- Accent color: Blue (for buttons/progress)

---

## Implementation Phases

### Phase 1: MVP (Week 1-2)
- Add tasks
- Display tasks
- Mark complete
- Delete tasks
- Local storage only

### Phase 2: Enhancement (Week 3-4)
- Backend API
- Database integration
- Daily auto-reset
- Progress tracking

### Phase 3: Advanced (Week 5+)
- Weekly/monthly history view
- Task categories/tags
- Time estimates
- User authentication
- Mobile app version

---

## Example Task Data Structure (JSON)

```json
{
  "tasks": [
    {
      "id": 1,
      "title": "Complete project proposal",
      "completed": false,
      "createdDate": "2026-12-30",
      "completedDate": null
    },
    {
      "id": 2,
      "title": "Review team feedback",
      "completed": true,
      "createdDate": "2026-12-30",
      "completedDate": "2026-12-30T10:30:00Z"
    }
  ],
  "dailyStats": {
    "date": "2026-12-30",
    "totalTasks": 2,
    "completedTasks": 1,
    "completionPercentage": 50
  }
}
```

---

## Success Criteria

✅ Users can add tasks quickly  
✅ Tasks persist through page refresh  
✅ Clear visual feedback for completed tasks  
✅ Automatic daily reset  
✅ Works on mobile and desktop  
✅ No complex authentication needed (optional for phase 2)  
✅ Fast loading time (<2 seconds)  

---

## Next Steps

1. Choose your tech stack from the options above
2. Set up development environment
3. Start with Phase 1 (MVP)
4. Test on mobile device
5. Add backend in Phase 2
6. Deploy to live server

**Ready to build? Pick your tech stack and I'll generate the code!** 🚀
