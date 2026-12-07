-- =====================================================================
-- MATCH MUSICAL - ETAPA 05 - SQL DOS TRIGGERS
-- 1. Log_Match + tr_match_log_situacao: trigger que grava na tabela de log
-- 2. tr_swipe_cria_match: trigger de regra de negocio (match no like mutuo)
-- Rodar no cliente MySQL (DBeaver/Workbench/mysql) depois dos scripts
-- 01_criacao_tabelas.sql e 02_insercao_dados.sql.
-- =====================================================================
USE match_musical;

-- =====================================================
-- TABELA (Etapa 5, pessoa 2): Log_Match
-- Objeto: tabela de auditoria do ciclo de vida do `Match`.
-- Cada linha registra UMA mudanca de situacao de um match
-- (Pendente, Ativo, Encerrado, Convertido): qual match, a
-- situacao anterior, a nova, quando e por qual usuario do
-- banco. Quem grava e o trigger tr_match_log_situacao;
-- ninguem insere aqui a mao e a aplicacao nao grava no log.
--
-- Justificativa semantica: o historico do match nao pode
-- sumir junto com ele. Por isso a FK usa ON DELETE SET NULL
-- (e nunca CASCADE): se o `Match` for apagado, a linha de
-- log sobrevive. A troca e que ela perde o vinculo com o id
-- do match apagado (id_match fica NULL). Por isso id_match
-- aceita NULL de proposito.
-- ON UPDATE CASCADE: se o id do match mudasse, o log
-- acompanharia.
--
-- CHECKs: situacao_nova e situacao_anterior usam o mesmo
-- dominio de `Match`.situacao. A anterior tambem e restrita
-- porque ela e sempre um valor que o `Match` ja teve, e o
-- proprio `Match` so aceita esses quatro.
--
-- Observacoes:
--  * DROP TABLE IF EXISTS permite rodar o script varias
--    vezes, mas APAGA TODO O LOG existente. Nao rodar de
--    novo no banco de entrega depois de usado.
--  * Sem esta tabela o trigger tr_match_log_situacao falha
--    ao disparar (qualquer UPDATE de situacao em `Match`
--    daria erro). Por isso este script vem ANTES do trigger.
--  * O trigger e so AFTER UPDATE: apagar um match (DELETE)
--    nao gera linha de log.
--  * `Match` e palavra reservada, por isso as crases.
--  * Nao ha indice extra: o MySQL ja cria um indice para a
--    FK id_match.
-- =====================================================
DROP TABLE IF EXISTS Log_Match;

CREATE TABLE Log_Match (
    id_log INT AUTO_INCREMENT PRIMARY KEY,
    id_match INT NULL,
    situacao_anterior VARCHAR(30) NOT NULL,
    situacao_nova VARCHAR(30) NOT NULL,
    data_hora DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    usuario_banco VARCHAR(100) NOT NULL,

    CONSTRAINT chk_log_match_situacao_anterior
        CHECK (situacao_anterior IN ('Ativo', 'Encerrado', 'Convertido', 'Pendente')),

    CONSTRAINT chk_log_match_situacao_nova
        CHECK (situacao_nova IN ('Ativo', 'Encerrado', 'Convertido', 'Pendente')),

    -- SET NULL (nao CASCADE): apagar o match nao pode apagar a auditoria.
    CONSTRAINT fk_log_match_match
        FOREIGN KEY (id_match)
        REFERENCES `Match`(id_match)
        ON DELETE SET NULL
        ON UPDATE CASCADE
);

-- Exemplo de consulta (as 10 ultimas mudancas registradas):
-- SELECT * FROM Log_Match ORDER BY id_log DESC LIMIT 10;


-- =====================================================
-- TRIGGER (Etapa 5, pessoa 2): auditoria da situacao do `Match`
-- Evento: AFTER UPDATE ON `Match`, FOR EACH ROW.
-- Acao: quando a situacao de um match muda, grava uma linha em
-- Log_Match com o id do match, a situacao anterior, a nova, a
-- data/hora (DEFAULT da tabela) e o usuario do banco.
--
-- Justificativa semantica: audita o ciclo de vida do match
-- (Pendente, Ativo, Encerrado, Convertido). Fica no banco, e
-- nao na aplicacao, porque a mudanca pode vir de qualquer
-- caminho (interface, procedimento, UPDATE manual) e todos
-- precisam deixar rastro. Por isso o procedimento
-- sp_converter_match_em_participacao NAO grava em Log_Match:
-- o UPDATE dele em `Match` ja dispara este trigger.
--
-- Decisoes de projeto:
--  * AFTER (e nao BEFORE): so registra depois que o UPDATE
--    passou pelo CHECK de `Match`.situacao. Se a situacao nova
--    for invalida, o UPDATE falha e nenhum log e gravado.
--  * IF OLD.situacao <> NEW.situacao: atualizar outra coluna
--    sem mudar a situacao nao gera log. `Match`.situacao e
--    NOT NULL, entao o <> nao precisa tratar NULL.
--  * Um UPDATE que atinge varios matches gera 1 linha de log
--    por match cuja situacao mudou (FOR EACH ROW).
--  * Usuario: USER() devolve quem esta conectado de fato (ex.:
--    sync_app@localhost). CURRENT_USER() dentro de trigger
--    devolve o DEFINER (quem criou o trigger, ex.: root), o que
--    nao identifica quem alterou o match.
--  * O trigger nao altera `Match` (erro 1442), nao faz COMMIT
--    e nao tem regra de negocio: so registra.
--  * Depende da tabela Log_Match (etapa5_log_match_ddl.sql):
--    rodar aquele script antes deste.
--  * `Match` e palavra reservada, por isso as crases.
-- =====================================================
DROP TRIGGER IF EXISTS tr_match_log_situacao;

DELIMITER $$
CREATE TRIGGER tr_match_log_situacao
AFTER UPDATE ON `Match`
FOR EACH ROW
BEGIN
    IF OLD.situacao <> NEW.situacao THEN
        INSERT INTO Log_Match
            (id_match, situacao_anterior, situacao_nova, usuario_banco)
        VALUES
            (NEW.id_match, OLD.situacao, NEW.situacao, USER());
    END IF;
END$$
DELIMITER ;

-- Exemplo de uso (rodar numa copia do banco, nao no de entrega):
-- UPDATE `Match` SET situacao = 'Encerrado' WHERE id_match = 1;
-- SELECT * FROM Log_Match ORDER BY id_log DESC LIMIT 10;
--   resultado: 1 linha com id_match 1, 'Ativo' -> 'Encerrado'.
-- UPDATE `Match` SET situacao = 'Encerrado' WHERE id_match = 1;
--   rodar de novo: a situacao nao mudou, nenhuma linha nova.


-- =====================================================
-- TRIGGER (Etapa 5, pessoa 6): cria o Match no like mutuo
-- Conceito: trigger de regra de negocio (AFTER INSERT ON Swipe)
--
-- Justificativa semantica: o match nasce do interesse mutuo,
-- que e a regra central do app. Evita match criado a mao ou
-- esquecido, que e a lacuna que a auditoria Swipe x Match da
-- Etapa 4 detecta ('Like mutuo sem match'). Cria o Match
-- 'Ativo' quando:
--   1. o swipe novo e positivo ('Like' ou 'Super Like');
--   2. nao e um swipe do usuario nele mesmo;
--   3. o outro usuario ja tinha dado um swipe positivo de volta;
--   4. ainda nao existe nenhum Match do par.
-- Match nao tem UNIQUE nem ordem fixa: (1, 5) e (5, 1) sao o
-- mesmo par, por isso o NOT EXISTS compara com LEAST/GREATEST
-- e um like repetido nao duplica o match (armadilha 5).
-- O trigger escreve em Match, nao em Swipe (sem erro 1442).
--
-- Cuidado A: com este trigger ativo, um like mutuo novo gera o
-- Match na hora, entao o teste com ROLLBACK da auditoria da
-- Etapa 4 deixa de mostrar 'Like mutuo sem match'. Rodem esse
-- teste antes de carregar o trigger, ou num banco sem ele.
--
-- Na interface: registrar um swipe e ver o match aparecer na
-- pagina Matches.
--
-- Exemplo de teste (nao altera o banco):
--   START TRANSACTION;
--   SELECT COUNT(*) AS antes FROM `Match`;            -- 30
--   INSERT INTO Swipe (tipo_decisao, id_usuario_realizou, id_usuario_encontrado)
--   VALUES ('Like', 5, 1);  -- o usuario 1 ja tinha dado Like no 5
--   INSERT INTO Swipe (tipo_decisao, id_usuario_realizou, id_usuario_encontrado)
--   VALUES ('Like', 5, 1);  -- repetido: nao cria outro match
--   SELECT COUNT(*) AS depois FROM `Match`;           -- 31
--   ROLLBACK;
-- =====================================================
DROP TRIGGER IF EXISTS tr_swipe_cria_match;

DELIMITER $$
CREATE TRIGGER tr_swipe_cria_match
    AFTER INSERT ON Swipe
    FOR EACH ROW
BEGIN
    IF NEW.tipo_decisao IN ('Like', 'Super Like')
       AND NEW.id_usuario_realizou <> NEW.id_usuario_encontrado
       AND EXISTS (
            SELECT 1
              FROM Swipe s
             WHERE s.id_usuario_realizou   = NEW.id_usuario_encontrado
               AND s.id_usuario_encontrado = NEW.id_usuario_realizou
               AND s.tipo_decisao IN ('Like', 'Super Like')
       )
       AND NOT EXISTS (
            SELECT 1
              FROM `Match` m
             WHERE LEAST(m.id_usuario_a, m.id_usuario_b)
                   = LEAST(NEW.id_usuario_realizou, NEW.id_usuario_encontrado)
               AND GREATEST(m.id_usuario_a, m.id_usuario_b)
                   = GREATEST(NEW.id_usuario_realizou, NEW.id_usuario_encontrado)
       )
    THEN
        INSERT INTO `Match` (id_usuario_a, id_usuario_b, situacao)
        VALUES (NEW.id_usuario_encontrado, NEW.id_usuario_realizou, 'Ativo');
END IF;
END$$
DELIMITER ;
