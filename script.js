const transactionForm = document.getElementById('transaction-form');
const descriptionInput = document.getElementById('description');
const amountInput = document.getElementById('amount');
const typeInput = document.getElementById('type');
const transactionList = document.getElementById('transaction-list');
const clearAllButton = document.getElementById('clear-all');
const analyzeButton = document.getElementById('analyze-btn');
const aiMessage = document.getElementById('ai-message');
const toast = document.getElementById('toast');
const chatForm = document.getElementById('chat-form');
const chatInput = document.getElementById('chat-input');
const chatMessages = document.getElementById('chat-messages');
const shortcutText = document.getElementById('shortcut-text');
const pasteShortcutButton = document.getElementById('paste-shortcut');
const importShortcutButton = document.getElementById('import-shortcut');

let transactions = JSON.parse(localStorage.getItem('transactions')) || [];

function saveTransactions() {
    localStorage.setItem('transactions', JSON.stringify(transactions));
}

function formatCurrency(amount) {
    return `RM${amount.toFixed(2)}`;
}

function showToast(message) {
    toast.textContent = message;
    toast.classList.add('show');
    window.clearTimeout(showToast.timeout);
    showToast.timeout = window.setTimeout(() => toast.classList.remove('show'), 2500);
}

function getTotals() {
    const totalIncome = transactions
        .filter(transaction => transaction.type === 'income')
        .reduce((sum, transaction) => sum + transaction.amount, 0);
    const totalExpenses = transactions
        .filter(transaction => transaction.type === 'expense')
        .reduce((sum, transaction) => sum + transaction.amount, 0);

    return {
        income: totalIncome,
        expenses: totalExpenses,
        balance: totalIncome - totalExpenses
    };
}

function updateSummary() {
    const totals = getTotals();
    document.getElementById('income-total').textContent = formatCurrency(totals.income);
    document.getElementById('expense-total').textContent = formatCurrency(totals.expenses);
    document.getElementById('balance').textContent = formatCurrency(totals.balance);
}

function addTransaction(description, amount, type) {
    transactions.push({
        id: globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
        description,
        amount,
        type,
        date: new Date().toLocaleDateString('ms-MY')
    });

    saveTransactions();
    updateSummary();
    renderTransactions();
    updateAIMessage();
}

function importShortcutText(text) {
    const amounts = [...text.matchAll(/\b(?:RM|MYR)\s*([0-9][0-9,]*(?:\.\d{1,2})?)\b/gi)];
    if (amounts.length !== 1) {
        showToast('Import perlu mengandungi satu jumlah RM atau MYR sahaja.');
        return false;
    }

    const amount = Number(amounts[0][1].replace(/,/g, ''));
    if (!Number.isFinite(amount) || amount <= 0) {
        showToast('Jumlah dalam teks tidak sah.');
        return false;
    }

    const income = /\b(received|credited|refund(?:ed)?|cashback|cash back|money in|transfer received|transfer in|diterima|wang masuk|duit masuk|pindahan diterima|pindahan masuk|terima wang)\b/i.test(text);
    const expense = /\b(paid|purchase|spent|sent|debited|deducted|dibayar|ditolak|didebitkan|transfer(?:red)? to|transfer(?:red)? out|payment (?:successful|completed|made)|bayaran (?:berjaya|dibuat)|pembayaran (?:berjaya|dibuat)|pembelian|wang keluar|duit keluar|hantar wang|pemindahan keluar|pindahan keluar)\b/i.test(text);

    if (income === expense) {
        showToast('Jenis transaksi tidak jelas. Teks perlu menyebut wang diterima atau bayaran dibuat.');
        return false;
    }

    addTransaction(
        income ? 'Touch ‘n Go eWallet money received' : 'Touch ‘n Go eWallet payment',
        amount,
        income ? 'income' : 'expense'
    );
    showToast('Transaksi iPhone berjaya diimport.');
    return true;
}

function renderTransactions() {
    transactionList.innerHTML = '';

    if (transactions.length === 0) {
        const emptyItem = document.createElement('li');
        emptyItem.className = 'empty-state';
        emptyItem.textContent = 'Belum ada transaksi.';
        transactionList.appendChild(emptyItem);
        clearAllButton.disabled = true;
        return;
    }

    clearAllButton.disabled = false;
    transactions
        .slice()
        .reverse()
        .forEach(transaction => {
            const item = document.createElement('li');
            item.className = 'transaction-item';

            const details = document.createElement('div');
            const title = document.createElement('strong');
            title.textContent = transaction.description;
            const date = document.createElement('small');
            date.textContent = transaction.date;
            details.append(title, date);

            const amount = document.createElement('span');
            amount.className = transaction.type === 'income' ? 'amount income' : 'amount expense';
            amount.textContent = `${transaction.type === 'income' ? '+' : '-'}${formatCurrency(transaction.amount)}`;

            const deleteButton = document.createElement('button');
            deleteButton.type = 'button';
            deleteButton.className = 'delete-btn';
            deleteButton.textContent = 'Padam';
            deleteButton.setAttribute('aria-label', `Padam ${transaction.description}`);
            deleteButton.addEventListener('click', () => deleteTransaction(transaction.id));

            item.append(details, amount, deleteButton);
            transactionList.appendChild(item);
        });
}

function deleteTransaction(id) {
    transactions = transactions.filter(transaction => transaction.id !== id);
    saveTransactions();
    updateSummary();
    renderTransactions();
    updateAIMessage();
    showToast('Transaksi telah dipadam.');
}

function updateAIMessage() {
    const totals = getTotals();
    if (transactions.length === 0) {
        aiMessage.textContent = 'Tambah transaksi untuk mendapatkan cadangan kewangan.';
        return;
    }

    if (totals.balance < 0) {
        aiMessage.textContent = `Perbelanjaan melebihi pendapatan sebanyak ${formatCurrency(Math.abs(totals.balance))}. Semak semula perbelanjaan tidak penting.`;
    } else if (totals.income === 0) {
        aiMessage.textContent = 'Catat pendapatan anda untuk mendapat analisis yang lebih lengkap.';
    } else {
        const savingsRate = (totals.balance / totals.income) * 100;
        aiMessage.textContent = `Anda menabung ${savingsRate.toFixed(1)}% daripada pendapatan. ${savingsRate >= 20 ? 'Tahniah, kadar simpanan anda sangat baik!' : 'Cubalah tingkatkan simpanan kepada sekurang-kurangnya 20%.'}`;
    }
}

function syncNativeTransactions() {
    if (!window.AndroidFinance) return;

    try {
        const pending = JSON.parse(window.AndroidFinance.getPendingTransactions());
        if (!Array.isArray(pending) || pending.length === 0) return;

        const knownIds = new Set(transactions.map(transaction => transaction.id));
        const imported = [];
        const acknowledgedIds = [];
        pending.forEach(transaction => {
            if (!transaction || typeof transaction.id !== 'string') return;
            if (knownIds.has(transaction.id)) {
                acknowledgedIds.push(transaction.id);
                return;
            }
            if ((transaction.type !== 'income' && transaction.type !== 'expense') ||
                !Number.isFinite(Number(transaction.amount)) ||
                Number(transaction.amount) <= 0) return;

            knownIds.add(transaction.id);
            acknowledgedIds.push(transaction.id);
            imported.push(transaction);
        });

        if (imported.length > 0) {
            transactions.push(...imported.map(transaction => ({
                ...transaction,
                amount: Number(transaction.amount)
            })));
            saveTransactions();
            updateSummary();
            renderTransactions();
            updateAIMessage();
            showToast(`${imported.length} transaksi Touch 'n Go ditambah.`);
        }

        if (acknowledgedIds.length > 0) {
            window.AndroidFinance.acknowledgeTransactions(JSON.stringify(acknowledgedIds));
        }
    } catch (error) {
        console.error('Tidak dapat menyegerakkan transaksi Android:', error);
    }
}

window.syncNativeTransactions = syncNativeTransactions;

function addChatMessage(message, sender = 'bot') {
    const messageElement = document.createElement('div');
    messageElement.className = `chat-message ${sender}`;

    if (sender === 'bot') {
        const avatar = document.createElement('span');
        avatar.className = 'chat-avatar';
        avatar.textContent = 'AI';
        messageElement.appendChild(avatar);
    }

    const text = document.createElement('p');
    text.textContent = message;
    messageElement.appendChild(text);
    chatMessages.appendChild(messageElement);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

function getBotReply(question) {
    const text = question.toLowerCase();
    const totals = getTotals();

    if (text.includes('keadaan') || text.includes('analisis') || text.includes('baki')) {
        if (transactions.length === 0) {
            return 'Belum ada transaksi. Tambah pendapatan dan perbelanjaan dahulu supaya saya boleh membuat analisis kewangan anda.';
        }
        const savingsRate = totals.income > 0 ? (totals.balance / totals.income) * 100 : 0;
        return `Ringkasan: pendapatan ${formatCurrency(totals.income)}, perbelanjaan ${formatCurrency(totals.expenses)}, baki ${formatCurrency(totals.balance)}. Kadar simpanan anda ialah ${savingsRate.toFixed(1)}%.`;
    }

    if (text.includes('simpan') || text.includes('menabung') || text.includes('tips')) {
        if (totals.income > 0) {
            const target = totals.income * 0.2;
            return `Saran: sasarkan simpanan sebanyak ${formatCurrency(target)} sebulan iaitu 20% pendapatan anda. Pisahkan wang simpanan sejurus gaji diterima dan kurangkan pembelian impulsif.`;
        }
        return 'Mulakan dengan menetapkan tujuan simpanan dan rekodkan pendapatan anda. Cuba simpan sekurang-kurangnya 10–20% daripada setiap pendapatan.';
    }

    if (text.includes('perbelanjaan') || text.includes('belanja') || text.includes('bajet')) {
        if (totals.expenses === 0) {
            return 'Belum ada rekod perbelanjaan. Tambah transaksi perbelanjaan untuk membantu saya mengenal pasti corak penggunaan anda.';
        }
        const expenses = transactions
            .filter(transaction => transaction.type === 'expense')
            .sort((a, b) => b.amount - a.amount);
        const biggest = expenses[0];
        return `Perbelanjaan terbesar anda setakat ini ialah "${biggest.description}" sebanyak ${formatCurrency(biggest.amount)}. Semak sama ada ia wajib atau boleh dikurangkan.`;
    }

    if (text.includes('pendapatan') || text.includes('gaji')) {
        return `Jumlah pendapatan anda sekarang ialah ${formatCurrency(totals.income)}. Pastikan anda menyimpan sebahagian sebelum membelanjakan baki pendapatan.`;
    }

    if (text.includes('halo') || text.includes('hai') || text.includes('hello')) {
        return 'Hai! Saya boleh bantu menganalisis pendapatan, perbelanjaan, bajet dan cadangan simpanan anda.';
    }

    return 'Saya boleh bantu dengan tiga perkara utama: analisis kewangan, tips simpanan dan semakan perbelanjaan. Cuba tanya, "Bagaimana keadaan kewangan saya?"';
}

chatForm.addEventListener('submit', event => {
    event.preventDefault();
    const question = chatInput.value.trim();
    if (!question) return;

    addChatMessage(question, 'user');
    chatInput.value = '';

    const typing = document.createElement('div');
    typing.className = 'chat-message bot chat-typing';
    typing.innerHTML = '<span class="chat-avatar">AI</span><p><span></span><span></span><span></span></p>';
    chatMessages.appendChild(typing);
    chatMessages.scrollTop = chatMessages.scrollHeight;

    window.setTimeout(() => {
        typing.remove();
        addChatMessage(getBotReply(question));
    }, 450);
});

document.querySelectorAll('[data-prompt]').forEach(button => {
    button.addEventListener('click', () => {
        chatInput.value = button.dataset.prompt;
        chatForm.requestSubmit();
    });
});

const navLinks = document.querySelectorAll('.nav-link');
const navSections = ['laman-utama', 'transaksi', 'ai-assistant', 'iphone-shortcut']
    .map(id => document.getElementById(id))
    .filter(Boolean);

if ('IntersectionObserver' in globalThis) {
    const sectionObserver = new IntersectionObserver(entries => {
        const visibleSection = entries
            .filter(entry => entry.isIntersecting)
            .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];

        if (!visibleSection) return;

        navLinks.forEach(link => {
            link.classList.toggle('active', link.getAttribute('href') === `#${visibleSection.target.id}`);
        });
    }, {
        rootMargin: '-25% 0px -55%',
        threshold: [0.1, 0.4, 0.7]
    });

    navSections.forEach(section => sectionObserver.observe(section));
}

transactionForm.addEventListener('submit', event => {
    event.preventDefault();

    const description = descriptionInput.value.trim();
    const amount = Number(amountInput.value);
    const type = typeInput.value;

    if (!description || !Number.isFinite(amount) || amount <= 0 || !type) {
        showToast('Sila lengkapkan semua maklumat dengan betul.');
        return;
    }

    addTransaction(description, amount, type);
    transactionForm.reset();
    showToast('Transaksi berjaya ditambah.');
});

pasteShortcutButton.addEventListener('click', async () => {
    if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
        showToast('Clipboard tidak tersedia. Tampal teks secara manual.');
        return;
    }

    try {
        shortcutText.value = await navigator.clipboard.readText();
        shortcutText.focus();
        showToast('Teks Shortcut telah ditampal.');
    } catch (error) {
        console.error('Tidak dapat membaca clipboard:', error);
        showToast('Akses clipboard ditolak. Tampal teks secara manual.');
    }
});

importShortcutButton.addEventListener('click', () => {
    const text = shortcutText.value.trim();
    if (!text) {
        showToast('Tiada teks transaksi untuk diimport.');
        return;
    }

    if (importShortcutText(text)) shortcutText.value = '';
});

clearAllButton.addEventListener('click', () => {
    if (transactions.length === 0) return;
    if (!window.confirm('Kosongkan semua transaksi?')) return;

    transactions = [];
    saveTransactions();
    updateSummary();
    renderTransactions();
    updateAIMessage();
    showToast('Semua transaksi telah dikosongkan.');
});

analyzeButton.addEventListener('click', () => {
    updateAIMessage();
    addChatMessage(aiMessage.textContent);
});

document.addEventListener('visibilitychange', () => {
    if (!document.hidden) syncNativeTransactions();
});
window.setInterval(syncNativeTransactions, 5000);

syncNativeTransactions();
updateSummary();
renderTransactions();
updateAIMessage();