---
name: write-mariadb-mybatis-sql
description: Create, modify, or review MariaDB DDL and MyBatis Mapper XML SQL for the ProcessMap project. Use for tables, columns, constraints, indexes, schema migrations, SELECT/INSERT/UPDATE/DELETE statements, mapper XML, SQL formatting, and database naming reviews that must follow uppercase SNAKE_CASE identifiers, required comments, aliases, and namespace/SQL-ID annotations.
---

# Write MariaDB MyBatis SQL

Write database artifacts for MariaDB and enforce every rule in this skill. Inspect `frontend/` as a reference for frontend concepts and data shapes, but do not treat its mock data or temporary API behavior as the final database contract.

## Inspect before writing

1. Read repository `AGENTS.md` and the existing schema or migration files.
2. Inspect related DTOs, domain objects, Mapper interfaces, and Mapper XML namespaces.
3. Derive the namespace comment from the Mapper XML `namespace` plus the exact statement `id`.
4. Preserve established business terminology while converting database identifiers to uppercase `SNAKE_CASE`.

## Target MariaDB

- Use MariaDB-compatible types, functions, DDL, generated-key behavior, and pagination.
- Do not introduce syntax specific to Oracle, PostgreSQL, SQL Server, or MySQL features unsupported by the project's MariaDB version.
- Use UTF-8-compatible character settings selected by the project. Do not guess a different collation when one is already established.

## Name database objects

- Prefix every ProcessMap application table name with `PRCM_` without exception, for example `PRCM_PROCESS_MAP` and `PRCM_USER`.
- Never create, rename, alter, reference, or drop an application table whose name does not start with `PRCM_`.
- Before creating or migrating tables, inspect the target schema for existing `PRCM_%` tables and all proposed names.
- If an existing table or database object conflicts with a proposed ProcessMap object, stop without changing the database and ask the user how to proceed. Never overwrite, reuse, rename, or drop an existing object by assumption.
- Keep the `PRCM_` prefix when deriving primary key, foreign key, constraint, and index names where practical, while respecting MariaDB identifier-length limits.
- Write every table, column, primary key, foreign key, constraint, sequence-like object, and index name in uppercase `SNAKE_CASE`.
- Use meaningful English identifiers. Avoid unexplained abbreviations.
- Write SQL reserved words and SQL function names in uppercase, including `SELECT`, `FROM`, `WHERE`, `INSERT`, `INTO`, `VALUES`, `UPDATE`, `SET`, `DELETE`, `JOIN`, `ON`, `ORDER BY`, `GROUP BY`, `COUNT`, `COALESCE`, and `NOW`.
- Use uppercase aliases such as `PM`, `PN`, or `PE`.
- Keep Java property and MyBatis binding names aligned with Java conventions, such as `#{processMapId}`. Binding names are not database identifiers and need not be uppercase.

## Write DDL comments

- Add a non-empty `COMMENT` to every table.
- Add a non-empty `COMMENT` to every column, including audit and key columns.
- Name constraints and indexes explicitly in uppercase `SNAKE_CASE`.

Use this pattern:

```sql
CREATE TABLE PRCM_PROCESS_MAP (
    PROCESS_MAP_ID BIGINT NOT NULL AUTO_INCREMENT COMMENT '프로세스 맵 식별자',
    PROCESS_MAP_NAME VARCHAR(200) NOT NULL COMMENT '프로세스 맵 이름',
    CREATED_AT DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '생성 일시',
    CONSTRAINT PK_PRCM_PROCESS_MAP PRIMARY KEY (PROCESS_MAP_ID)
) COMMENT = '프로세스 맵 기본 정보';
```

Reject DDL if a table or any column lacks a comment.

## Format every Mapper XML statement

- Add `<!-- 쿼리의 역할 -->` immediately above every `<select>`, `<insert>`, `<update>`, and `<delete>` statement.
- Make the role comment specific, for example `<!-- 프로세스 맵 목록을 조회 -->`.
- Add `/* namespace.statementId */` immediately after `SELECT`, `INSERT`, or `UPDATE`.
- Use the exact Mapper XML namespace and exact statement ID; never copy a different statement's comment.
- List selected columns explicitly. Never use `SELECT *`.
- Use `#{...}` for values and never interpolate request-controlled values with `${...}`.
- Keep indentation consistent with the examples below.

## Alias every FROM table

- Assign an alias even when the `FROM` clause contains only one table.
- Qualify every selected, joined, filtered, grouped, and ordered column with its alias.
- Give every joined table a distinct uppercase alias.

## Start every WHERE clause consistently

- Start each `WHERE` clause with `WHERE 1 = 1`.
- Put every actual condition on a following `AND` line.
- Apply this rule to static and dynamic conditions.

Use dynamic conditions like this:

```xml
 WHERE 1 = 1
<if test="processMapName != null and processMapName != ''">
   AND PM.PROCESS_MAP_NAME = #{processMapName}
</if>
```

## Follow these statement patterns

Replace the sample namespace with the Mapper XML's real fully qualified namespace.

```xml
<!-- 프로세스 맵 목록을 조회 -->
<select id="selectProcessMapList" resultType="ProcessMapDto">
  SELECT /* com.example.processmap.mapper.ProcessMapMapper.selectProcessMapList */
         PM.PROCESS_MAP_ID,
         PM.PROCESS_MAP_NAME,
         PM.CREATED_AT
    FROM PRCM_PROCESS_MAP PM
   WHERE 1 = 1
     AND PM.USE_YN = #{useYn}
   ORDER BY PM.PROCESS_MAP_ID DESC
</select>

<!-- 프로세스 맵을 수정 -->
<update id="updateProcessMap">
  UPDATE /* com.example.processmap.mapper.ProcessMapMapper.updateProcessMap */
         PRCM_PROCESS_MAP PM
     SET PM.PROCESS_MAP_NAME = #{processMapName},
         PM.UPDATED_AT = NOW()
   WHERE 1 = 1
     AND PM.PROCESS_MAP_ID = #{processMapId}
</update>

<!-- 프로세스 맵을 등록 -->
<insert id="insertProcessMap" useGeneratedKeys="true" keyProperty="processMapId">
  INSERT /* com.example.processmap.mapper.ProcessMapMapper.insertProcessMap */
    INTO PRCM_PROCESS_MAP (
         PROCESS_MAP_NAME,
         CREATED_AT
    ) VALUES (
         #{processMapName},
         NOW()
    )
</insert>

<!-- 프로세스 맵을 삭제 -->
<delete id="deleteProcessMap">
  DELETE PM
    FROM PRCM_PROCESS_MAP PM
   WHERE 1 = 1
     AND PM.PROCESS_MAP_ID = #{processMapId}
</delete>
```

For `DELETE`, follow the project's required role comment and `WHERE 1 = 1` structure. Add an operation comment after `DELETE` only if the project later adopts that convention explicitly.

## Review before handoff

- Confirm the SQL is valid for MariaDB.
- Confirm every ProcessMap application table begins with `PRCM_` and no proposed object conflicts with an existing schema object.
- Confirm all database identifiers use uppercase `SNAKE_CASE`.
- Confirm every table and column has a meaningful comment.
- Confirm every statement has a role comment immediately above it.
- Confirm every `SELECT`, `INSERT`, and `UPDATE` has the correct `/* namespace.statementId */` comment.
- Confirm every `FROM` table has an uppercase alias, including single-table queries.
- Confirm all referenced columns in queries with a `FROM` clause are alias-qualified.
- Confirm every `WHERE` starts with `WHERE 1 = 1` and subsequent predicates use `AND`.
- Confirm reserved words and function names are uppercase.
- Confirm Mapper interface methods and XML statement IDs match.
- Run Mapper integration tests or a MariaDB syntax check when available.
