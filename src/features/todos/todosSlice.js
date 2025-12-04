// src/features/todos/todosSlice.js
import {
  createSlice,
  createSelector,
  createAsyncThunk,
  createEntityAdapter,
} from '@reduxjs/toolkit'
import { client } from '../../api/client'
import { StatusFilters } from '../filters/filtersSlice'

// Use an entity adapter for normalized todos
const todosAdapter = createEntityAdapter()

// --- Initial State ---
// Add a `backup` field so we can restore the list after "Clear Completed"
const initialState = todosAdapter.getInitialState({
  status: 'idle',
  backup: null, // { ids, entities } snapshot, or null
})

// --- Thunks ---

export const fetchTodos = createAsyncThunk('todos/fetchTodos', async () => {
  const response = await client.get('/fakeApi/todos')
  return response.todos
})

export const saveNewTodo = createAsyncThunk(
  'todos/saveNewTodo',
  async (text) => {
    const initialTodo = { text }
    const response = await client.post('/fakeApi/todos', {
      todo: initialTodo,
    })
    return response.todo
  }
)

// --- Slice ---

const todosSlice = createSlice({
  name: 'todos',
  initialState,
  reducers: {
    // Add a todo directly (used by some parts of the tutorial)
    todoAdded: todosAdapter.addOne,

    todoToggled(state, action) {
      const todoId = action.payload
      const todo = state.entities[todoId]
      if (todo) {
        todo.completed = !todo.completed
      }
    },

    todoColorSelected: {
      reducer(state, action) {
        const { color, todoId } = action.payload
        if (state.entities[todoId]) {
          state.entities[todoId].color = color
        }
      },
      prepare(todoId, color) {
        return {
          payload: { todoId, color },
        }
      },
    },

    // Delete a single todo
    todoDeleted: todosAdapter.removeOne,

    // Mark ALL todos completed
    allTodosCompleted(state) {
      Object.values(state.entities).forEach((todo) => {
        todo.completed = true
      })
    },

    // Clear COMPLETED todos, but first save a backup for undo
    completedTodosCleared(state) {
      // Save a full snapshot before we modify anything
      state.backup = {
        ids: state.ids.slice(),
        entities: { ...state.entities },
      }

      const completedIds = Object.values(state.entities)
        .filter((todo) => todo.completed)
        .map((todo) => todo.id)

      todosAdapter.removeMany(state, completedIds)
    },

    // 🔥 New: Restore from backup (Undo Clear)
    restoreTodos(state) {
      if (state.backup) {
        state.ids = state.backup.ids
        state.entities = state.backup.entities
        state.backup = null // optional: one-time undo
      }
    },
  },

  extraReducers: (builder) => {
    builder
      .addCase(fetchTodos.pending, (state) => {
        state.status = 'loading'
      })
      .addCase(fetchTodos.fulfilled, (state, action) => {
        todosAdapter.setAll(state, action.payload)
        state.status = 'idle'
      })
      .addCase(saveNewTodo.fulfilled, todosAdapter.addOne)
  },
})

// --- Actions ---

export const {
  allTodosCompleted,
  completedTodosCleared,
  restoreTodos,      // 👈 NEW ACTION
  todoAdded,
  todoColorSelected,
  todoDeleted,
  todoToggled,
} = todosSlice.actions

export default todosSlice.reducer

// --- Selectors ---

export const {
  selectAll: selectTodos,
  selectById: selectTodoById,
} = todosAdapter.getSelectors((state) => state.todos)

export const selectTodoIds = createSelector(
  selectTodos,
  (todos) => todos.map((todo) => todo.id)
)

// Filtered todos based on status + colors
export const selectFilteredTodos = createSelector(
  selectTodos,
  (state) => state.filters,
  (todos, filters) => {
    const { status, colors } = filters
    const showAllCompletions = status === StatusFilters.All

    if (showAllCompletions && colors.length === 0) {
      return todos
    }

    const completedStatus = status === StatusFilters.Completed

    return todos.filter((todo) => {
      const statusMatches =
        showAllCompletions || todo.completed === completedStatus
      const colorMatches =
        colors.length === 0 || colors.includes(todo.color)
      return statusMatches && colorMatches
    })
  }
)

// IDs of filtered todos
export const selectFilteredTodoIds = createSelector(
  selectFilteredTodos,
  (filteredTodos) => filteredTodos.map((todo) => todo.id)
)

// Optional: whether we *can* undo
export const selectCanUndoClear = (state) => Boolean(state.todos.backup)
