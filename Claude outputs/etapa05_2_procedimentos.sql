-- =====================================================================
-- MATCH MUSICAL - ETAPA 05 - SQL DOS PROCEDIMENTOS
-- 1. sp_converter_match_em_participacao: procedimento de atualizacao de dados
-- 2. sp_sincronizar_situacao_grupos: procedimento com CURSOR
-- Rodar no cliente MySQL (DBeaver/Workbench/mysql) depois dos scripts
-- 01_criacao_tabelas.sql e 02_insercao_dados.sql.
-- =====================================================================
USE match_musical;

-- =====================================================
-- PROCEDIMENTO (Etapa 5, pessoa 4): converter match em participacao
-- Acao: transforma um match musico-grupo em uma linha de
-- Participa e marca o match como 'Convertido'.
--
-- Justificativa semantica: fecha o ciclo do app previsto no
-- minimundo. O match que termina com a entrada do musico no
-- grupo vira participacao, e o match sai de 'Ativo'.
-- Regras (cada violacao gera SIGNAL com a mensagem para a
-- interface):
--   - a funcao e obrigatoria (Participa.funcao, VARCHAR(100));
--   - o match precisa existir e estar 'Ativo';
--   - o match precisa ser entre um Musico e um Grupo_Musical,
--     em qualquer ordem (id_usuario_a, id_usuario_b). Match
--     entre dois musicos ou entre dois grupos nao vira
--     participacao;
--   - se o musico ja e integrante ativo do grupo, a conversao
--     e recusada.
-- Musico que saiu e volta ao mesmo grupo: a PK de Participa e
-- (id_musico, id_grupo_musical), entao nao cabe uma segunda
-- linha para o par. A linha 'Inativo' e reativada: situacao
-- volta a 'Ativo', data_entrada passa a ser hoje, data_saida
-- volta a NULL e a funcao e a informada.
--
-- Transacao unica: qualquer erro desfaz tudo (ROLLBACK) e o
-- RESIGNAL repassa a mensagem original para a aplicacao.
-- O log da mudanca de situacao do match e gravado pelo trigger
-- tr_match_log_situacao (pessoa 2); este procedimento nao grava
-- em Log_Match, para nao duplicar a linha.
-- Atencao: o START TRANSACTION confirma qualquer transacao que
-- estiver aberta na sessao. Por isso nao da para testar com
-- ROLLBACK: teste numa copia do banco (scripts 01 e 02).
-- =====================================================
DROP PROCEDURE IF EXISTS sp_converter_match_em_participacao;

DELIMITER $$
CREATE PROCEDURE sp_converter_match_em_participacao(
    IN p_id_match INT,
    IN p_funcao   VARCHAR(100)
)
BEGIN
    DECLARE v_usuario_a INT;
    DECLARE v_usuario_b INT;
    DECLARE v_situacao  VARCHAR(30);
    DECLARE v_id_musico INT;
    DECLARE v_id_grupo  INT;
    DECLARE v_funcao    VARCHAR(100);
    DECLARE v_msg       VARCHAR(255);

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;

    SET v_funcao = NULLIF(TRIM(p_funcao), '');
    IF v_funcao IS NULL THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Informe a funcao do musico no grupo.';
    END IF;

    -- FOR UPDATE trava o match ate o COMMIT: duas conversoes
    -- simultaneas do mesmo match nao passam as duas.
    SELECT id_usuario_a, id_usuario_b, situacao
      INTO v_usuario_a, v_usuario_b, v_situacao
      FROM `Match`
     WHERE id_match = p_id_match
       FOR UPDATE;

    IF v_situacao IS NULL THEN
        SET v_msg = CONCAT('Match ', COALESCE(p_id_match, 'NULL'),
                           ' nao encontrado.');
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_msg;
    END IF;

    IF v_situacao <> 'Ativo' THEN
        SET v_msg = CONCAT('So um match Ativo pode ser convertido; o match ',
                           p_id_match, ' esta ', v_situacao, '.');
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_msg;
    END IF;

    -- Descobre quem e o musico e quem e o grupo, em qualquer ordem.
    IF EXISTS (SELECT 1 FROM Musico WHERE id_usuario = v_usuario_a)
       AND EXISTS (SELECT 1 FROM Grupo_Musical WHERE id_usuario = v_usuario_b) THEN
        SET v_id_musico = v_usuario_a;
        SET v_id_grupo  = v_usuario_b;
    ELSEIF EXISTS (SELECT 1 FROM Musico WHERE id_usuario = v_usuario_b)
       AND EXISTS (SELECT 1 FROM Grupo_Musical WHERE id_usuario = v_usuario_a) THEN
        SET v_id_musico = v_usuario_b;
        SET v_id_grupo  = v_usuario_a;
    ELSE
        SET v_msg = CONCAT('O match ', p_id_match,
                           ' nao e entre um musico e um grupo; nao vira participacao.');
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_msg;
    END IF;

    -- Integrante ativo segue a definicao da Etapa 4: situacao = 'Ativo'.
    IF EXISTS (SELECT 1
                 FROM Participa
                WHERE id_musico = v_id_musico
                  AND id_grupo_musical = v_id_grupo
                  AND situacao = 'Ativo') THEN
        SET v_msg = CONCAT('O musico ', v_id_musico,
                           ' ja e integrante ativo do grupo ', v_id_grupo, '.');
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_msg;
    END IF;

    IF EXISTS (SELECT 1
                 FROM Participa
                WHERE id_musico = v_id_musico
                  AND id_grupo_musical = v_id_grupo) THEN
        -- Musico voltando ao grupo: reativa a linha existente.
        UPDATE Participa
           SET situacao     = 'Ativo',
               data_entrada = CURDATE(),
               data_saida   = NULL,
               funcao       = v_funcao
         WHERE id_musico = v_id_musico
           AND id_grupo_musical = v_id_grupo;
    ELSE
        INSERT INTO Participa
            (id_musico, id_grupo_musical, data_entrada, funcao, situacao, data_saida)
        VALUES
            (v_id_musico, v_id_grupo, CURDATE(), v_funcao, 'Ativo', NULL);
    END IF;

    UPDATE `Match`
       SET situacao = 'Convertido'
     WHERE id_match = p_id_match;

    COMMIT;
END$$
DELIMITER ;

-- Exemplos de chamada (no seed; rodar numa copia do banco):
-- CALL sp_converter_match_em_participacao(2, 'Vocalista');
--   match 2 = musico 1 x grupo 31. O musico 1 saiu do grupo 31
--   em 2022 (Participa 'Inativo'): a linha e reativada.
-- CALL sp_converter_match_em_participacao(11, 'Violinista');
--   match 11 = grupo 73 x musico 22 (ordem invertida): insere
--   a participacao do musico 22 na orquestra 73.
-- CALL sp_converter_match_em_participacao(1, 'Guitarrista');
--   erro: o match 1 e entre dois musicos (1 e 2).
-- CALL sp_converter_match_em_participacao(3, 'Guitarrista');
--   erro: o match 3 esta Encerrado.


-- =====================================================
-- PROCEDIMENTO COM CURSOR (Etapa 5, pessoa 5): sincronizar a
-- situacao dos grupos
-- Acao: percorre todos os grupos e deixa as vagas e a situacao
-- de cada um coerentes com os integrantes e as vagas reais.
-- Devolve quantos grupos mudaram e quantas vagas foram fechadas.
--
-- Justificativa semantica: o aviso "procurando integrantes"
-- de um grupo e ter vaga aberta (mesma leitura da consulta 3
-- do 04_consultas.sql). Esse aviso e a situacao do grupo ficam
-- desatualizados quando musicos entram ou saem. Regras:
--   1. Formacao completa, conforme o tipo do grupo:
--      - Orquestra: integrantes ativos >= Orquestra.qnt_integrantes
--        (sem quantidade esperada, nunca e considerada completa);
--      - Banda e Coral: nao ha vaga aberta.
--   2. Ao completar, as vagas abertas do grupo sao fechadas.
--   3. Situacao do grupo: 'Ativo' se tem integrante ativo ou
--      ainda procura integrantes (vaga aberta); 'Inativo' se nao
--      tem nenhum dos dois. Grupo_Musical.situacao so aceita
--      'Ativo' e 'Inativo' (chk_grupo_musical_situacao).
-- Definicoes da Etapa 4: integrante ativo e
-- Participa.situacao = 'Ativo'; vaga aberta e
-- Vaga.situacao = 'Aberta'.
--
-- Por que cursor, e nao um UPDATE unico:
--   - a regra de "formacao completa" muda conforme o tipo do
--     grupo (Orquestra compara com qnt_integrantes; Banda e
--     Coral olham as vagas);
--   - cada grupo escreve em duas tabelas, e a segunda escrita
--     depende da primeira: a situacao e decidida com as vagas
--     que sobraram depois do fechamento do mesmo grupo;
--   - sem cursor seriam dois UPDATEs em sequencia (Vaga e depois
--     Grupo_Musical), repetindo a regra do tipo nos dois. O
--     ROW_COUNT() deles conta linhas, nao grupos: o UPDATE de
--     Vaga conta vagas, e um grupo que teve vagas fechadas e
--     situacao alterada apareceria nos dois UPDATEs.
--   O cursor trata um grupo por vez, aplica a regra do tipo,
--   faz as duas escritas pela PK do grupo corrente e soma os
--   contadores devolvidos a interface.
-- Os indices da Etapa 4 (Participa e Vaga por situacao e grupo)
-- atendem as duas contagens feitas a cada grupo.
-- Transacao unica: qualquer erro desfaz a sincronizacao inteira.
-- Altera Vaga e Grupo_Musical: teste numa copia do banco.
-- =====================================================
DROP PROCEDURE IF EXISTS sp_sincronizar_situacao_grupos;

DELIMITER $$
CREATE PROCEDURE sp_sincronizar_situacao_grupos(
    OUT p_grupos_atualizados INT,
    OUT p_vagas_fechadas     INT
)
BEGIN
    -- 1) Variaveis
    DECLARE v_fim            BOOLEAN DEFAULT FALSE;
    DECLARE v_id_grupo       INT;
    DECLARE v_situacao_atual VARCHAR(50);
    DECLARE v_tipo           VARCHAR(10);
    DECLARE v_qnt_esperada   INT;
    DECLARE v_ativos         INT;
    DECLARE v_abertas        INT;
    DECLARE v_fechadas       INT;
    DECLARE v_completa       BOOLEAN;
    DECLARE v_nova_situacao  VARCHAR(50);

    -- 2) Cursor: um grupo por linha, com o tipo e a quantidade
    --    esperada (so a Orquestra tem).
    DECLARE cur_grupos CURSOR FOR
        SELECT g.id_usuario,
               g.situacao,
               CASE
                   WHEN b.id_grupo_musical IS NOT NULL THEN 'Banda'
                   WHEN o.id_grupo_musical IS NOT NULL THEN 'Orquestra'
                   WHEN c.id_grupo_musical IS NOT NULL THEN 'Coral'
               END,
               o.qnt_integrantes
          FROM Grupo_Musical g
          LEFT JOIN Banda     b ON b.id_grupo_musical = g.id_usuario
          LEFT JOIN Orquestra o ON o.id_grupo_musical = g.id_usuario
          LEFT JOIN Coral     c ON c.id_grupo_musical = g.id_usuario
         ORDER BY g.id_usuario;

    -- 3) Handlers
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_fim = TRUE;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    SET p_grupos_atualizados = 0;
    SET p_vagas_fechadas     = 0;

    START TRANSACTION;
    OPEN cur_grupos;

    percorre_grupos: LOOP
        FETCH cur_grupos
         INTO v_id_grupo, v_situacao_atual, v_tipo, v_qnt_esperada;
        IF v_fim THEN
            LEAVE percorre_grupos;
        END IF;

        SELECT COUNT(*) INTO v_ativos
          FROM Participa
         WHERE situacao = 'Ativo'
           AND id_grupo_musical = v_id_grupo;

        SELECT COUNT(*) INTO v_abertas
          FROM Vaga
         WHERE situacao = 'Aberta'
           AND id_grupo_musical = v_id_grupo;

        -- Regra 1: formacao completa conforme o tipo.
        IF v_tipo = 'Orquestra' THEN
            SET v_completa = (v_qnt_esperada IS NOT NULL
                              AND v_ativos >= v_qnt_esperada);
        ELSE
            SET v_completa = (v_abertas = 0);
        END IF;

        -- Regra 2: grupo completo nao procura mais integrantes.
        SET v_fechadas = 0;
        IF v_completa AND v_abertas > 0 THEN
            UPDATE Vaga
               SET situacao = 'Fechada'
             WHERE situacao = 'Aberta'
               AND id_grupo_musical = v_id_grupo;
            SET v_fechadas = ROW_COUNT();
            SET v_abertas  = v_abertas - v_fechadas;
            SET p_vagas_fechadas = p_vagas_fechadas + v_fechadas;
        END IF;

        -- Regra 3: situacao com as vagas que sobraram.
        SET v_nova_situacao = IF(v_ativos > 0 OR v_abertas > 0,
                                 'Ativo', 'Inativo');

        IF NOT (v_situacao_atual <=> v_nova_situacao) THEN
            UPDATE Grupo_Musical
               SET situacao = v_nova_situacao
             WHERE id_usuario = v_id_grupo;
        END IF;

        -- Conta o grupo uma vez, se mudou a situacao ou as vagas.
        IF v_fechadas > 0
           OR NOT (v_situacao_atual <=> v_nova_situacao) THEN
            SET p_grupos_atualizados = p_grupos_atualizados + 1;
        END IF;
    END LOOP;

    CLOSE cur_grupos;
    COMMIT;
END$$
DELIMITER ;

-- Exemplo de chamada (rodar numa copia do banco):
-- CALL sp_sincronizar_situacao_grupos(@grupos, @vagas);
-- SELECT @grupos AS grupos_atualizados, @vagas AS vagas_fechadas;
-- Rodar de novo logo em seguida devolve 0 e 0: o procedimento
-- so muda o que esta incoerente.
