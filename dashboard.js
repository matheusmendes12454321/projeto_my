// Configuração Supabase (mesmo do auth.js)
const SUPABASE_URL = 'SUA_URL_SUPABASE_AQUI';
const SUPABASE_KEY = 'SUA_CHAVE_SUPABASE_AQUI';
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// Variáveis globais
let currentUser = null;
let saldoAtual = 0;

// Verificar autenticação
async function checkAuth() {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
        window.location.href = 'index.html';
        return;
    }
    
    currentUser = session.user;
    loadUserData();
    loadDashboardData();
}

// Carregar dados do usuário
async function loadUserData() {
    // Buscar dados do usuário
    const { data: usuario } = await supabase
        .from('usuarios')
        .select('*')
        .eq('auth_id', currentUser.id)
        .single();
    
    if (usuario) {
        document.getElementById('userName').textContent = usuario.nome;
        document.getElementById('userEmail').textContent = usuario.email;
    }
    
    // Atualizar data atual
    const dataAtual = new Date().toLocaleDateString('pt-BR', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });
    document.getElementById('currentDate').textContent = dataAtual;
}

// Carregar dados do dashboard
async function loadDashboardData() {
    // Buscar saldo
    const { data: saldo } = await supabase
        .from('saldos')
        .select('*')
        .eq('usuario_id', currentUser.id)
        .single();
    
    if (saldo) {
        saldoAtual = saldo.total_geral || 0;
        document.getElementById('saldoTotal').textContent = 
            formatCurrency(saldoAtual);
    }
    
    // Buscar transações do dia
    const hoje = new Date().toISOString().split('T')[0];
    const { data: transacoesHoje } = await supabase
        .from('transacoes')
        .select('*')
        .eq('usuario_id', currentUser.id)
        .gte('data_transacao', hoje)
        .lte('data_transacao', hoje);
    
    let vendasHoje = 0;
    let gastosHoje = 0;
    
    if (transacoesHoje) {
        transacoesHoje.forEach(t => {
            if (t.tipo === 'venda') vendasHoje += t.valor;
            if (t.tipo === 'gasto') gastosHoje += t.valor;
        });
    }
    
    document.getElementById('vendasHoje').textContent = formatCurrency(vendasHoje);
    document.getElementById('gastosHoje').textContent = formatCurrency(gastosHoje);
    document.getElementById('lucroMes').textContent = formatCurrency(vendasHoje - gastosHoje);
    
    // Buscar últimas transações
    const { data: ultimasTransacoes } = await supabase
        .from('transacoes')
        .select('*')
        .eq('usuario_id', currentUser.id)
        .order('data_transacao', { ascending: false })
        .limit(10);
    
    updateTransacoesTable(ultimasTransacoes || []);
    
    // Gerar gráficos
    generateCharts();
}

// Formatar moeda
function formatCurrency(value) {
    return 'R$ ' + parseFloat(value || 0).toLocaleString('pt-BR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

// Atualizar tabela de transações
function updateTransacoesTable(transacoes) {
    const tbody = document.querySelector('#tabelaTransacoes tbody');
    tbody.innerHTML = '';
    
    transacoes.forEach(transacao => {
        const tipoClass = transacao.tipo === 'venda' ? 'success' : 'danger';
        const tipoText = transacao.tipo === 'venda' ? 'Venda' : 'Gasto';
        
        const row = `
            <tr>
                <td>${new Date(transacao.data_transacao).toLocaleDateString('pt-BR')}</td>
                <td>${transacao.descricao}</td>
                <td>${transacao.categoria}</td>
                <td>
                    <span class="badge bg-${tipoClass}">${tipoText}</span>
                </td>
                <td class="${transacao.tipo === 'venda' ? 'text-success' : 'text-danger'}">
                    ${transacao.tipo === 'venda' ? '+' : '-'} ${formatCurrency(transacao.valor)}
                </td>
                <td>
                    <button class="btn btn-sm btn-outline-primary">
                        <i class="fas fa-edit"></i>
                    </button>
                </td>
            </tr>
        `;
        tbody.innerHTML += row;
    });
}

// Gerar gráficos
async function generateCharts() {
    // Gráfico de fluxo de caixa (últimos 30 dias)
    const trintaDiasAtras = new Date();
    trintaDiasAtras.setDate(trintaDiasAtras.getDate() - 30);
    
    const { data: transacoesPeriodo } = await supabase
        .from('transacoes')
        .select('*')
        .eq('usuario_id', currentUser.id)
        .gte('data_transacao', trintaDiasAtras.toISOString().split('T')[0])
        .order('data_transacao', { ascending: true });
    
    // Agrupar por data
    const dadosPorData = {};
    
    if (transacoesPeriodo) {
        transacoesPeriodo.forEach(t => {
            const data = t.data_transacao;
            if (!dadosPorData[data]) {
                dadosPorData[data] = { vendas: 0, gastos: 0 };
            }
            if (t.tipo === 'venda') {
                dadosPorData[data].vendas += t.valor;
            } else {
                dadosPorData[data].gastos += t.valor;
            }
        });
    }
    
    const datas = Object.keys(dadosPorData).sort();
    const vendasData = datas.map(d => dadosPorData[d].vendas);
    const gastosData = datas.map(d => dadosPorData[d].gastos);
    
    // Gráfico 1: Fluxo de Caixa
    const fluxoCaixaChart = new ApexCharts(document.querySelector("#chartFluxoCaixa"), {
        series: [
            { name: 'Vendas', data: vendasData, color: '#28a745' },
            { name: 'Gastos', data: gastosData, color: '#dc3545' }
        ],
        chart: {
            type: 'area',
            height: 350,
            toolbar: { show: false }
        },
        dataLabels: { enabled: false },
        stroke: { curve: 'smooth' },
        xaxis: { categories: datas },
        yaxis: { labels: { formatter: (val) => 'R$ ' + val.toFixed(2) } }
    });
    
    fluxoCaixaChart.render();
    
    // Gráfico 2: Distribuição de Gastos
    const gastosPorCategoria = {};
    
    if (transacoesPeriodo) {
        transacoesPeriodo
            .filter(t => t.tipo === 'gasto')
            .forEach(t => {
                gastosPorCategoria[t.categoria] = (gastosPorCategoria[t.categoria] || 0) + t.valor;
            });
    }
    
    const gastosChart = new ApexCharts(document.querySelector("#chartGastos"), {
        series: Object.values(gastosPorCategoria),
        chart: {
            type: 'donut',
            height: 350
        },
        labels: Object.keys(gastosPorCategoria),
        colors: ['#4e54c8', '#8f94fb', '#28a745', '#dc3545', '#ffc107', '#17a2b8'],
        legend: { position: 'bottom' }
    });
    
    gastosChart.render();
}

// Navegação entre páginas
document.querySelectorAll('[data-page]').forEach(link => {
    link.addEventListener('click', function(e) {
        e.preventDefault();
        
        // Remover classe active de todos
        document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
        document.querySelectorAll('.page-content').forEach(p => p.classList.remove('active'));
        
        // Adicionar active no link clicado
        this.classList.add('active');
        
        // Mostrar página correspondente
        const pageId = this.getAttribute('data-page');
        document.getElementById(pageId).classList.add('active');
        
        // Carregar conteúdo da página se necessário
        loadPageContent(pageId);
    });
});

// Carregar conteúdo dinâmico das páginas
async function loadPageContent(pageId) {
    const container = document.getElementById(pageId);
    
    switch(pageId) {
        case 'transacoes':
            container.innerHTML = await loadTransacoesPage();
            break;
        case 'produtos':
            container.innerHTML = await loadProdutosPage();
            break;
        case 'fornecedores':
            container.innerHTML = await loadFornecedoresPage();
            break;
        case 'relatorios':
            container.innerHTML = await loadRelatoriosPage();
            break;
        case 'configuracoes':
            container.innerHTML = await loadConfiguracoesPage();
            break;
    }
}

// Funções de carregamento de páginas
async function loadTransacoesPage() {
    return `
        <div class="card">
            <div class="card-header d-flex justify-content-between align-items-center">
                <h5 class="mb-0">Todas as Transações</h5>
                <button class="btn btn-primary" data-bs-toggle="modal" data-bs-target="#novaTransacaoModal">
                    <i class="fas fa-plus me-2"></i>Nova Transação
                </button>
            </div>
            <div class="card-body">
                <div class="table-responsive">
                    <table class="table table-hover" id="tabelaTodasTransacoes">
                        <thead>
                            <tr>
                                <th>Data</th>
                                <th>Descrição</th>
                                <th>Categoria</th>
                                <th>Tipo</th>
                                <th>Valor</th>
                                <th>Pagamento</th>
                                <th>Ações</th>
                            </tr>
                        </thead>
                        <tbody>
                            <!-- Carregado por JavaScript -->
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    `;
}

// Sidebar toggle para mobile
document.getElementById('sidebarToggle')?.addEventListener('click', function() {
    document.querySelector('.sidebar').classList.toggle('active');
});

// Logout
async function logout() {
    await supabase.auth.signOut();
    window.location.href = 'index.html';
}

// Inicializar
document.addEventListener('DOMContentLoaded', function() {
    checkAuth();
    
    // Atualizar a cada 30 segundos
    setInterval(loadDashboardData, 30000);
});

// Exportar para HTML
window.checkAuth = checkAuth;
window.loadDashboardData = loadDashboardData;
window.logout = logout;