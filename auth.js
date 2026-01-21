// 🔐 CONFIGURAÇÃO SUPABASE
const SUPABASE_URL = 'https://zdyfoayhemeumwxwuvkt.supabase.co';  // Cole sua URL
const SUPABASE_KEY = 'sb_publishable_ywyO5TuTjcc7OZGBfTBP3Q_3niuwQsa'; // Cole sua chave

// Inicializar Supabase
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// Verificar se usuário já está logado
async function checkAuth() {
    const { data: { session } } = await supabase.auth.getSession();
    if (session) {
        window.location.href = 'dashboard.html';
    }
}

// LOGIN
document.getElementById('loginForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;
    
    const { data, error } = await supabase.auth.signInWithPassword({
        email: email,
        password: password
    });
    
    if (error) {
        alert('Erro ao fazer login: ' + error.message);
        return;
    }
    
    // Criar usuário na tabela se não existir
    await criarUsuarioNoBanco(data.user);
    
    alert('Login realizado com sucesso!');
    window.location.href = 'dashboard.html';
});

// CADASTRO
document.getElementById('registerForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const nome = document.getElementById('registerNome').value;
    const email = document.getElementById('registerEmail').value;
    const telefone = document.getElementById('registerTelefone').value;
    const password = document.getElementById('registerPassword').value;
    const confirmPassword = document.getElementById('registerConfirmPassword').value;
    
    if (password !== confirmPassword) {
        alert('As senhas não coincidem!');
        return;
    }
    
    if (password.length < 6) {
        alert('A senha deve ter pelo menos 6 caracteres');
        return;
    }
    
    // Registrar usuário no Supabase Auth
    const { data, error } = await supabase.auth.signUp({
        email: email,
        password: password,
        options: {
            data: {
                nome: nome,
                telefone: telefone
            }
        }
    });
    
    if (error) {
        alert('Erro ao criar conta: ' + error.message);
        return;
    }
    
    // Criar usuário na nossa tabela
    await criarUsuarioNoBanco(data.user, nome, telefone);
    
    alert('Conta criada com sucesso! Verifique seu e-mail para confirmar.');
    document.getElementById('login-tab').click();
    document.getElementById('loginEmail').value = email;
});

// Criar usuário na tabela usuarios
async function criarUsuarioNoBanco(user, nome = null, telefone = null) {
    const { data: usuarioExistente } = await supabase
        .from('usuarios')
        .select('*')
        .eq('auth_id', user.id)
        .single();
    
    if (!usuarioExistente) {
        const { error } = await supabase
            .from('usuarios')
            .insert([
                {
                    auth_id: user.id,
                    nome: nome || user.user_metadata?.nome || user.email.split('@')[0],
                    email: user.email,
                    telefone: telefone || user.user_metadata?.telefone || '',
                    tipo_usuario: 'vendedor'
                }
            ]);
        
        if (!error) {
            // Criar saldo inicial
            await supabase
                .from('saldos')
                .insert([
                    {
                        usuario_id: user.id,
                        saldo_caixa: 0,
                        saldo_banco: 0,
                        saldo_carteira: 0,
                        total_geral: 0
                    }
                ]);
        }
    }
}

// LOGOUT
async function logout() {
    await supabase.auth.signOut();
    window.location.href = 'index.html';
}

// Verificar autenticação ao carregar
checkAuth();

// Exportar para usar em outros arquivos
window.supabaseClient = supabase;
window.logout = logout;