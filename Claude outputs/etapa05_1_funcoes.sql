-- =====================================================================
-- MATCH MUSICAL - ETAPA 05 - SQL DAS FUNCOES
-- 1. fn_taxa_retribuicao_usuario: percentual dos swipes positivos retribuidos
-- 2. fn_compatibilidade_vaga: diagnostico de nivel musico x vaga
--    (estrutura condicional: IF + CASE)
-- Rodar no cliente MySQL (DBeaver/Workbench/mysql) depois dos scripts
-- 01_criacao_tabelas.sql e 02_insercao_dados.sql.
-- =====================================================================
USE match_musical;

-- =====================================================
-- FUNCAO (Etapa 5, pessoa 1): taxa de retribuicao do usuario
-- Pergunta que responde: "Que percentual dos swipes positivos
-- deste usuario recebeu um Like ou Super Like de volta?"
--
-- Justificativa semantica: mede a reciprocidade do interesse
-- demonstrado pelo usuario, sem depender de Match (o seed
-- contem matches sem swipes). Cada swipe positivo dado conta
-- uma vez no denominador, inclusive se houver repeticoes.
-- EXISTS impede que varias respostas positivas multipliquem
-- o numerador. Swipe para si mesmo nao e retribuicao.
-- Sem swipes positivos, a taxa e 0.00.
-- =====================================================
DROP FUNCTION IF EXISTS fn_taxa_retribuicao_usuario;

DELIMITER $$
CREATE FUNCTION fn_taxa_retribuicao_usuario(p_id_usuario INT)
RETURNS DECIMAL(5,2)
READS SQL DATA
BEGIN
    DECLARE v_total BIGINT DEFAULT 0;
    DECLARE v_retribuidos BIGINT DEFAULT 0;

    SELECT COUNT(*),
           COALESCE(SUM(
               CASE WHEN s.id_usuario_encontrado <> s.id_usuario_realizou
                     AND EXISTS (
                         SELECT 1
                         FROM Swipe AS resposta
                         WHERE resposta.id_usuario_realizou = s.id_usuario_encontrado
                           AND resposta.id_usuario_encontrado = s.id_usuario_realizou
                           AND resposta.tipo_decisao IN ('Like', 'Super Like')
                     )
                    THEN 1 ELSE 0 END
           ), 0)
      INTO v_total, v_retribuidos
      FROM Swipe AS s
     WHERE s.id_usuario_realizou = p_id_usuario
       AND s.tipo_decisao IN ('Like', 'Super Like');

    RETURN COALESCE(ROUND(v_retribuidos * 100.0 / NULLIF(v_total, 0), 2), 0.00);
END$$
DELIMITER ;

-- Exemplo de uso (no seed, o usuario 1 tem 2 de 3 swipes positivos retribuidos):
-- SELECT fn_taxa_retribuicao_usuario(1) AS taxa_percentual; -- 66.67


-- =====================================================
-- FUNCAO (Etapa 5, pessoa 3): compatibilidade do musico com a vaga
-- Conceito: funcao com estrutura condicional (IF + CASE)
-- Pergunta que responde: "Este musico tem nivel suficiente
-- para esta vaga?"
--
-- Justificativa semantica: mostra ao musico, antes de dar
-- like, se ele atende ao nivel minimo da vaga. Devolve um
-- diagnostico em texto:
--   'Nao encontrado'   musico ou vaga nao existem
--   'Vaga fechada'     a vaga nao esta mais 'Aberta'
--   'Compativel'       sem nivel minimo, ou nivel do musico
--                      igual ou acima do minimo
--   'Abaixo do nivel'  nivel do musico abaixo do minimo
-- Usa a mesma escala do FIELD() da Consulta 6 (Iniciante = 1
-- ... Profissional = 5) e a mesma definicao de vaga aberta
-- da Etapa 4 (situacao = 'Aberta'). Musico sem nivel
-- cadastrado: FIELD(NULL, ...) devolve 0, entao o resultado
-- e 'Abaixo do nivel' (comportamento seguro).
-- Compara so por nivel: nao junta funcao_instrumento com
-- Instrumento.nome (armadilha 9).
-- READS SQL DATA: a funcao so le tabelas (evita o erro 1418).
--
-- Na interface: coluna 'Compatibilidade' na lista de vagas
-- abertas, para o musico selecionado.
--
-- Exemplo de chamada:
--   SELECT fn_compatibilidade_vaga(1, 1);  -- 'Compatível'
--   SELECT fn_compatibilidade_vaga(1, 3);  -- 'Abaixo do nível'
--   SELECT fn_compatibilidade_vaga(1, 5);  -- 'Vaga fechada'
--
--   SELECT v.id_vaga, g.nome_grupo, v.nivel_minimo,
--          fn_compatibilidade_vaga(1, v.id_vaga) AS compatibilidade
--     FROM Vaga v
--     JOIN Grupo_Musical g ON g.id_usuario = v.id_grupo_musical
--    WHERE v.situacao = 'Aberta';
-- =====================================================
DROP FUNCTION IF EXISTS fn_compatibilidade_vaga;

DELIMITER $$
CREATE FUNCTION fn_compatibilidade_vaga(p_id_musico INT, p_id_vaga INT)
    RETURNS VARCHAR(20)
    READS SQL DATA
BEGIN
    DECLARE v_musico_existe INT DEFAULT 0;
    DECLARE v_vaga_existe   INT DEFAULT 0;
    DECLARE v_nivel_musico  VARCHAR(50);
    DECLARE v_nivel_minimo  VARCHAR(50);
    DECLARE v_situacao_vaga VARCHAR(50);
    DECLARE v_peso_musico   INT;
    DECLARE v_peso_vaga     INT;

SELECT COUNT(*), MAX(nivel_experiencia)
INTO v_musico_existe, v_nivel_musico
FROM Musico
WHERE id_usuario = p_id_musico;

SELECT COUNT(*), MAX(situacao), MAX(nivel_minimo)
INTO v_vaga_existe, v_situacao_vaga, v_nivel_minimo
FROM Vaga
WHERE id_vaga = p_id_vaga;

IF v_musico_existe = 0 OR v_vaga_existe = 0 THEN
        RETURN 'Não encontrado';
END IF;

    IF v_situacao_vaga <> 'Aberta' THEN
        RETURN 'Vaga fechada';
END IF;

    IF v_nivel_minimo IS NULL THEN
        RETURN 'Compatível';
END IF;

    SET v_peso_musico = FIELD(v_nivel_musico,
        'Iniciante', 'Basico', 'Intermediario', 'Avancado', 'Profissional');
    SET v_peso_vaga = FIELD(v_nivel_minimo,
        'Iniciante', 'Basico', 'Intermediario', 'Avancado', 'Profissional');

RETURN CASE
           WHEN v_peso_musico >= v_peso_vaga THEN 'Compatível'
           ELSE 'Abaixo do nível'
    END;
END $$
DELIMITER ;
