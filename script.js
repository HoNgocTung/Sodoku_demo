// --- Sudoku core: generator (backtracking), renderer, UI logic
const boardEl = document.getElementById('board');
const timerEl = document.getElementById('timer');
const mistakesEl = document.getElementById('mistakes');
const newBtn = document.getElementById('newBtn');
const pauseBtn = document.getElementById('pauseBtn');
const hintBtn = document.getElementById('hintBtn');
const checkBtn = document.getElementById('checkBtn');
const solveBtn = document.getElementById('solveBtn');
const difficultySelect = document.getElementById('difficulty');
const numpad = document.getElementById('numpad');
const gameOverModal = document.getElementById('gameOverModal');
const playAgainBtn = document.getElementById('playAgainBtn');
const pauseOverlay = document.getElementById('pauseOverlay');

let solution = []; // full solved board
let puzzle = []; // with blanks as 0
let userBoard = []; // user's current inputs
let selectedCell = null; // { el, r, c }
let timer = null;
let seconds = 0;
let mistakes = 0;
let isPaused = false;
const MISTAKE_LIMIT = 3;

// helpers
function copyBoard(b) { return b.map(r => r.slice()) }
function shuffleArray(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]] } }

// generate full board
function generateFull() {
  const grid = Array.from({ length: 9 }, () => Array(9).fill(0));
  // fill diagonal boxes
  for (let k = 0; k < 9; k += 3) {
    let nums = [1, 2, 3, 4, 5, 6, 7, 8, 9]; shuffleArray(nums);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) grid[k + i][k + j] = nums[i * 3 + j];
  }
  // backtracking fill
  function isSafe(r, c, val) {
    for (let i = 0; i < 9; i++) if (grid[r][i] === val || grid[i][c] === val) return false;
    const br = Math.floor(r / 3) * 3, bc = Math.floor(c / 3) * 3;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (grid[br + i][bc + j] === val) return false;
    return true;
  }
  function solveCell(pos = 0) {
    if (pos === 81) return true;
    const r = Math.floor(pos / 9), c = pos % 9;
    if (grid[r][c] !== 0) return solveCell(pos + 1);
    let nums = [1, 2, 3, 4, 5, 6, 7, 8, 9]; shuffleArray(nums);
    for (const n of nums) { if (isSafe(r, c, n)) { grid[r][c] = n; if (solveCell(pos + 1)) return true; grid[r][c] = 0 } }
    return false;
  }
  solveCell(0);
  return grid;
}

function removeCells(full, toRemove) {
  const g = copyBoard(full);
  let removed = 0;
  const cells = [];
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) cells.push([r, c]);
  shuffleArray(cells);
  for (const [r, c] of cells) {
    if (removed >= toRemove) break;
    g[r][c] = 0;
    // For simplicity we won't check uniqueness of solution in this demo (costly).
    removed++;
  }
  return g;
}

// render grid
function render() {
  boardEl.innerHTML = '';
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const val = puzzle[r][c];
      const cell = document.createElement('div');
      cell.className = 'cell';
      if ((c + 1) % 3 === 0 && c < 8) cell.classList.add('border-r');
      if ((r + 1) % 3 === 0 && r < 8) cell.classList.add('border-b');

      cell.dataset.r = r; cell.dataset.c = c;
      const input = document.createElement('input');
      input.type = 'text'; input.maxLength = 1;
      
      if (val !== 0) {
        cell.classList.add('fixed');
        input.value = val;
        input.readOnly = true;
      } else {
        input.value = userBoard[r][c] === 0 ? '' : userBoard[r][c];
        input.readOnly = false;
        input.addEventListener('input', (e) => {
          const v = e.target.value.replace(/[^1-9]/g, '').slice(-1);
          e.target.value = v;
          setCell(r, c, v === '' ? 0 : Number(v));
        });
      }
      cell.appendChild(input);
      boardEl.appendChild(cell);
    }
  }
}

function selectCell(cellEl) {
  if (!cellEl || cellEl.classList.contains('fixed') || cellEl.classList.contains('user-fixed')) return;
  clearSelection();
  selectedCell = {
    el: cellEl,
    r: Number(cellEl.dataset.r),
    c: Number(cellEl.dataset.c)
  };
  cellEl.classList.add('selected');
  cellEl.querySelector('input').focus();
}
function clearSelection() {
  const prev = boardEl.querySelector('.selected');
  if (prev) prev.classList.remove('selected');
  selectedCell = null;
}

function setCell(r, c, val) {
  if (puzzle[r][c] !== 0) return; // Can't change fixed cells
  userBoard[r][c] = val;
  const cellEl = boardEl.children[r * 9 + c];
  const input = cellEl.querySelector('input');
  input.value = val === 0 ? '' : val;
  
  // Clear previous correctness states
  cellEl.classList.remove('correct', 'incorrect');
  
  if (val !== 0) {
    if (val !== solution[r][c]) {
      mistakes++;
      mistakesEl.textContent = mistakes;
      cellEl.classList.add('incorrect');
      cellEl.classList.add('error');
      // Remove shake animation class, but keep incorrect state
      setTimeout(() => cellEl.classList.remove('error'), 300);

      if (mistakes >= MISTAKE_LIMIT) {
        gameOver();
      }
    } else {
      cellEl.classList.add('correct');
      cellEl.classList.add('user-fixed'); // Lock the cell
      input.readOnly = true; // Make input non-editable
      checkCompletion(r, c);
      // Check if board is complete
      if (isBoardComplete()) {
        stopTimer();
        showToast('Chúc mừng! Bạn đã hoàn thành đúng.');
      }
    }
  }
}

function checkCompletion(r, c) {
  const getCurrentVal = (row, col) => puzzle[row][col] !== 0 ? puzzle[row][col] : userBoard[row][col];

  // Check row
  let isRowComplete = true;
  for (let i = 0; i < 9; i++) {
    if (getCurrentVal(r, i) !== solution[r][i]) {
      isRowComplete = false;
      break;
    }
  }
  if (isRowComplete) {
    for (let i = 0; i < 9; i++) {
      boardEl.children[r * 9 + i].classList.add('completed');
    }
  }

  // Check column
  let isColComplete = true;
  for (let i = 0; i < 9; i++) {
    if (getCurrentVal(i, c) !== solution[i][c]) {
      isColComplete = false;
      break;
    }
  }
  if (isColComplete) {
    for (let i = 0; i < 9; i++) {
      boardEl.children[i * 9 + c].classList.add('completed');
    }
  }

  // Check 3x3 box
  const startRow = Math.floor(r / 3) * 3;
  const startCol = Math.floor(c / 3) * 3;
  let isBoxComplete = true;
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      if (getCurrentVal(startRow + i, startCol + j) !== solution[startRow + i][startCol + j]) isBoxComplete = false;
      if (isBoxComplete) boardEl.children[(startRow + i) * 9 + (startCol + j)].classList.add('completed');
    }
  }
}

function isBoardComplete() {
    for (let r = 0; r < 9; r++) {
        for (let c = 0; c < 9; c++) {
            const currentVal = puzzle[r][c] !== 0 ? puzzle[r][c] : userBoard[r][c];
            if (currentVal === 0 || currentVal !== solution[r][c]) {
                return false;
            }
        }
    }
    return true;
}

function gameOver() {
  stopTimer();
  
  // Disable all inputs and buttons to end the game
  boardEl.querySelectorAll('input').forEach(input => {
    input.readOnly = true;
  });
  hintBtn.disabled = true; checkBtn.disabled = true; solveBtn.disabled = true;

  // Show game over modal
  gameOverModal.classList.add('show');
}

// UI actions
function newPuzzle() {
  stopTimer(); seconds = 0; mistakes = 0;
  mistakesEl.textContent = 0; timerEl.textContent = '00:00';
  clearSelection();
  const toRemove = parseInt(difficultySelect.value, 10);
  gameOverModal.classList.remove('show'); // Hide modal if it was open
  hintBtn.disabled = false; checkBtn.disabled = false; solveBtn.disabled = false;
  solution = generateFull();
  puzzle = removeCells(solution, toRemove);
  userBoard = Array.from({ length: 9 }, () => Array(9).fill(0));
  render();
  startTimer();
}

function pauseGame() {
  if (isPaused) return;
  isPaused = true;
  stopTimer();
  pauseOverlay.classList.add('show');
}

function resumeGame() {
  if (!isPaused) return;
  isPaused = false;
  startTimer();
  pauseOverlay.classList.remove('show');
}


function startTimer() { stopTimer(); timer = setInterval(() => { seconds++; const mm = Math.floor(seconds / 60).toString().padStart(2, '0'); const ss = (seconds % 60).toString().padStart(2, '0'); timerEl.textContent = mm + ':' + ss }, 1000) }
function stopTimer() { if (timer) { clearInterval(timer); timer = null } }

function showToast(message, duration = 3000) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.add('show');
  setTimeout(() => {
    toast.classList.remove('show');
  }, duration);
}

hintBtn.addEventListener('click', () => {
  const empties = [];
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (puzzle[r][c] === 0 && userBoard[r][c] === 0) {
        empties.push([r, c]);
      }
    }
  }
  if (empties.length === 0) return;
  const [r, c] = empties[Math.floor(Math.random() * empties.length)];
  setCell(r, c, solution[r][c]);
});

checkBtn.addEventListener('click', () => {
  let hasError = false;
  let isFull = true;
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (puzzle[r][c] === 0) { // Check only user-filled cells
        const userVal = userBoard[r][c];
        if (userVal === 0) {
          isFull = false;
          continue;
        }
        if (userVal !== solution[r][c]) {
          hasError = true;
          const cellEl = boardEl.children[r * 9 + c];
          cellEl.classList.add('error');
          setTimeout(() => cellEl.classList.remove('error'), 400);
        }
      }
    }
  }
  if (hasError) {
    showToast('Có vài ô chưa đúng.');
  } else if (!isFull) {
    showToast('Bảng chưa được điền đầy đủ.');
  } else {
    showToast('Tuyệt vời! Các số bạn đã điền đều đúng.');
    if (isBoardComplete()) {
        stopTimer();
        showToast('Chúc mừng! Bạn đã hoàn thành đúng.');
    }
  }
});

solveBtn.addEventListener('click', () => {
  if (!confirm('Bạn có chắc muốn xem lời giải?')) return;
  userBoard = copyBoard(solution);
  // To display the solution, we need to merge it into the userBoard for rendering
  for(let r=0; r<9; r++) {
    for(let c=0; c<9; c++) {
        if(puzzle[r][c] === 0) {
            userBoard[r][c] = solution[r][c];
        }
    }
  }
  render();
  stopTimer();
});

newBtn.addEventListener('click', () => newPuzzle());

// keyboard handling
document.addEventListener('keydown', (e) => {
  if (isPaused) return;
  if (!selectedCell) return;
  const { r, c } = selectedCell;
  if (e.key >= '1' && e.key <= '9') {
    if (cellIsLocked(selectedCell.el)) return;
    setCell(r, c, Number(e.key));
  } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
    setCell(r, c, 0);
  } else if (e.key.startsWith('Arrow')) {
    e.preventDefault();
    let { r: newR, c: newC } = selectedCell;
    if (e.key === 'ArrowUp') newR = Math.max(0, newR - 1);
    if (e.key === 'ArrowDown') newR = Math.min(8, newR + 1);
    if (e.key === 'ArrowLeft') newC = Math.max(0, newC - 1);
    if (e.key === 'ArrowRight') newC = Math.min(8, newC + 1);
    
    let nextCellEl = boardEl.children[newR * 9 + newC];
    while(nextCellEl.classList.contains('fixed')) {
        if (e.key === 'ArrowUp') { newR = Math.max(0, newR - 1); }
        if (e.key === 'ArrowDown') { newR = Math.min(8, newR + 1); }
        if (e.key === 'ArrowLeft') { newC = Math.max(0, newC - 1); }
        if (e.key === 'ArrowRight') { newC = Math.min(8, newC + 1); }
        if (newR === selectedCell.r && newC === selectedCell.c) break; // Stuck
        nextCellEl = boardEl.children[newR * 9 + newC];
    }
    selectCell(nextCellEl);
  }
});

boardEl.addEventListener('click', (e) => {
  const cell = e.target.closest('.cell');
  if (cell) selectCell(cell);
});

pauseBtn.addEventListener('click', pauseGame);

pauseOverlay.addEventListener('click', resumeGame);

playAgainBtn.addEventListener('click', newPuzzle);

// numpad
function buildNumpad() {
  for (let i = 1; i <= 9; i++) {
    const b = document.createElement('button');
    b.textContent = i;
    b.addEventListener('click', () => {
      if (!selectedCell) return;
      setCell(selectedCell.r, selectedCell.c, i);
    });
    numpad.appendChild(b)
  }
  const del = document.createElement('button');
  del.textContent = 'Del';
  del.addEventListener('click', () => {
    if (!selectedCell) return;
    setCell(selectedCell.r, selectedCell.c, 0);
  });
  numpad.appendChild(del)
}

// init
buildNumpad();
newPuzzle();
