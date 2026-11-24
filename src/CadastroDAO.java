import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.sql.Types;
import java.util.List;

/**
 * Cadastro pela interface web: perfis sem senha (Usuario.senha NULL, script
 * 09_cadastro_sem_senha.sql) e vagas abertas por um grupo.
 * Todo acesso e SQL explicito por PreparedStatement. Cada cadastro e uma
 * transacao so: ou entram todas as linhas (Usuario + subtipo + ...), ou
 * nenhuma, e a especializacao Usuario -> Musico | Grupo_Musical nunca fica
 * pela metade.
 */
public class CadastroDAO extends BaseDAO {
    /** Particao de Grupo_Musical: cada grupo e exatamente uma Banda, Orquestra ou Coral. */
    public static final List<String> TIPOS_GRUPO = List.of("Banda", "Orquestra", "Coral");

    public record NovoMusico(String usuario, String email, String nome, String categoria,
                             String nivel, String biografia) {
    }

    /** Grupo que precisa de integrantes: ja nasce com a primeira vaga aberta. */
    public record NovoGrupo(String usuario, String email, String nome, String tipo, String cidade,
                            String descricao, Integer idGenero, String funcaoVaga, String nivelVaga) {
    }

    // =====================================================
    // CADASTRO: musico sem senha
    // Conceito: transacao com INSERT na superentidade (Usuario)
    //           e no subtipo (Musico), mesmo id_usuario (PK = FK)
    // =====================================================
    public int cadastrarMusico(NovoMusico musico) throws SQLException {
        return inTransaction(connection -> {
            int id = inserirUsuario(connection, musico.usuario(), musico.email());
            String sql = """
                    INSERT INTO Musico (id_usuario, nome, nivel_experiencia, categoria_principal, biografia)
                    VALUES (?, ?, ?, ?, ?)
                    """;
            try (PreparedStatement statement = connection.prepareStatement(sql)) {
                statement.setInt(1, id);
                statement.setString(2, musico.nome());
                statement.setString(3, musico.nivel());
                statement.setString(4, musico.categoria());
                statement.setString(5, musico.biografia());
                statement.executeUpdate();
            }
            return id;
        });
    }

    // =====================================================
    // CADASTRO: grupo que procura integrantes, sem senha
    // Conceito: transacao com as duas especializacoes de uma vez
    //           (Usuario -> Grupo_Musical -> Banda/Orquestra/Coral),
    //           a associativa Grupo_Genero e a primeira Vaga
    // =====================================================
    public int cadastrarGrupo(NovoGrupo grupo) throws SQLException {
        // O nome da tabela do subtipo sai de uma lista fechada, nunca do texto da tela.
        String sqlSubtipo = switch (grupo.tipo()) {
            case "Banda" -> "INSERT INTO Banda (id_grupo_musical) VALUES (?)";
            case "Orquestra" -> "INSERT INTO Orquestra (id_grupo_musical) VALUES (?)";
            case "Coral" -> "INSERT INTO Coral (id_grupo_musical) VALUES (?)";
            default -> throw new IllegalArgumentException("Tipo de grupo invalido: " + grupo.tipo());
        };
        return inTransaction(connection -> {
            int id = inserirUsuario(connection, grupo.usuario(), grupo.email());
            String sql = """
                    INSERT INTO Grupo_Musical (id_usuario, nome_grupo, data_criacao, descricao,
                                               situacao, cidade_atuacao)
                    VALUES (?, ?, CURDATE(), ?, 'Ativo', ?)
                    """;
            try (PreparedStatement statement = connection.prepareStatement(sql)) {
                statement.setInt(1, id);
                statement.setString(2, grupo.nome());
                statement.setString(3, grupo.descricao());
                statement.setString(4, grupo.cidade());
                statement.executeUpdate();
            }
            try (PreparedStatement statement = connection.prepareStatement(sqlSubtipo)) {
                statement.setInt(1, id);
                statement.executeUpdate();
            }
            if (grupo.idGenero() != null) {
                try (PreparedStatement statement = connection.prepareStatement(
                        "INSERT INTO Grupo_Genero (id_grupo_musical, id_genero_musical) VALUES (?, ?)")) {
                    statement.setInt(1, id);
                    statement.setInt(2, grupo.idGenero());
                    statement.executeUpdate();
                }
            }
            inserirVaga(connection, id, grupo.funcaoVaga(), grupo.nivelVaga(), null);
            return id;
        });
    }

    // =====================================================
    // CADASTRO: nova vaga aberta por um grupo
    // Devolve 0 se o usuario nao for um Grupo_Musical.
    // =====================================================
    public int abrirVaga(int idGrupo, String funcao, String nivelMinimo, String descricao) throws SQLException {
        return inTransaction(connection -> {
            try (PreparedStatement statement = connection.prepareStatement(
                    "SELECT 1 FROM Grupo_Musical WHERE id_usuario = ? FOR UPDATE")) {
                statement.setInt(1, idGrupo);
                try (ResultSet result = statement.executeQuery()) {
                    if (!result.next()) {
                        return 0;
                    }
                }
            }
            return inserirVaga(connection, idGrupo, funcao, nivelMinimo, descricao);
        });
    }

    /** INSERT em Usuario com senha NULL. Devolve o id gerado. */
    private static int inserirUsuario(Connection connection, String usuario, String email) throws SQLException {
        String sql = "INSERT INTO Usuario (nome_usuario, email, senha) VALUES (?, ?, NULL)";
        try (PreparedStatement statement = connection.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)) {
            statement.setString(1, usuario);
            statement.setString(2, email);
            statement.executeUpdate();
            try (ResultSet keys = statement.getGeneratedKeys()) {
                if (!keys.next()) {
                    throw new SQLException("O banco nao retornou o ID do usuario criado.");
                }
                return keys.getInt(1);
            }
        }
    }

    /** INSERT em Vaga (situacao 'Aberta' pelo DEFAULT). Devolve o id gerado. */
    private static int inserirVaga(Connection connection, int idGrupo, String funcao, String nivelMinimo,
                                   String descricao) throws SQLException {
        String sql = """
                INSERT INTO Vaga (funcao_instrumento, nivel_minimo, descricao, id_grupo_musical)
                VALUES (?, ?, ?, ?)
                """;
        try (PreparedStatement statement = connection.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)) {
            statement.setString(1, funcao);
            if (nivelMinimo == null) {
                statement.setNull(2, Types.VARCHAR);
            } else {
                statement.setString(2, nivelMinimo);
            }
            statement.setString(3, descricao);
            statement.setInt(4, idGrupo);
            statement.executeUpdate();
            try (ResultSet keys = statement.getGeneratedKeys()) {
                if (!keys.next()) {
                    throw new SQLException("O banco nao retornou o ID da vaga criada.");
                }
                return keys.getInt(1);
            }
        }
    }
}
