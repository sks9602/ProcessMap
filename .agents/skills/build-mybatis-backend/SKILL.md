---
name: build-mybatis-backend
description: Implement or modify Java Spring Boot backend features using the mandatory Controller → Service → ServiceImpl → MyBatis Mapper → XML SQL flow. Use for REST APIs, business services, database CRUD, MyBatis mapper interfaces or XML statements, DTOs, transactions, and backend tests in the ProcessMap project.
---

# Build MyBatis Backend

Implement backend features with this fixed call flow:

```text
HTTP Request
  → Controller
  → Service interface
  → ServiceImpl
  → Mapper interface
  → Mapper XML SQL
  → Database
```

Do not skip a layer. Do not place SQL in annotations, controllers, or services.

## Inspect before editing

1. Read the repository `AGENTS.md`.
2. Inspect the existing backend package, build file, MyBatis configuration, DTO naming, error response, and test conventions.
3. For DDL or Mapper XML work, also read `../write-mariadb-mybatis-sql/SKILL.md` and enforce its MariaDB naming, comment, alias, and SQL formatting rules.
4. Preserve established conventions unless they conflict with this skill's mandatory call flow.
5. If no backend exists, scaffold it under `backend/` with Java 21, Spring Boot, MyBatis, Bean Validation, and a build wrapper.

## Use this structure

```text
backend/src/main/java/.../processmap/
├── controller/
├── service/
│   ├── ProcessMapService.java
│   └── impl/ProcessMapServiceImpl.java
├── mapper/ProcessMapMapper.java
├── dto/
├── domain/
├── exception/
└── config/

backend/src/main/resources/
├── application.yml
└── mapper/ProcessMapMapper.xml
```

Group packages by feature when the codebase already uses feature-first packaging, but retain all five layers.

## Comment classes and methods

- Add a `/** ... */` block/Javadoc comment immediately above every class, interface, enum, record, constructor, and method.
- Describe purpose and responsibility. Add `@param`, `@return`, `@throws`, transaction behavior, or invariants when they provide useful contract information.
- Keep comments accurate when behavior changes and avoid restating the declaration without adding meaning.
- Inside every implemented method, write `//` pseudocode phase comments before the corresponding logic. Express validation, lookup, calculation, persistence, and response phases as applicable.
- Place a specific `//` line comment immediately above every Mapper invocation, including reads, writes, batch calls, and affected-row checks.
- Do not add meaningless comments such as `// Mapper 호출`; state what is queried or changed and why.

Use this pattern:

```java
/**
 * Creates and manages process maps.
 */
@Service
public class ProcessMapServiceImpl implements ProcessMapService {

    /**
     * Creates a process map after validating its business identity.
     */
    @Transactional
    public ProcessMapResponse createProcessMap(CreateProcessMapRequest request) {
        // 1. Validate domain rules that cannot be expressed by Bean Validation.
        validateCreateRequest(request);

        // 2. Query whether another process map already uses the requested name.
        boolean exists = processMapMapper.existsByName(request.name());
        validateDuplicateName(exists);

        // 3. Insert the validated process map and populate its generated identifier.
        processMapMapper.insertProcessMap(toRecord(request));

        // 4. Return the persisted result through the API response model.
        return toResponse(request);
    }
}
```

## Implement each layer

### Controller

- Accept and validate HTTP input with `@Valid` and Bean Validation.
- Enforce authentication and authorization for protected resources.
- Restrict supported content types and reject oversized or malformed requests consistently.
- Call only the Service interface.
- Return response DTOs and correct HTTP status codes.
- Keep business rules and persistence calls out of the controller.

### Service interface

- Declare use-case-oriented methods.
- Use DTOs or domain types, never web framework request objects.
- Do not expose Mapper-specific parameter maps as the public contract.

### ServiceImpl

- Annotate with `@Service` and implement the Service interface.
- Inject the Mapper through constructor injection.
- Apply business rules, orchestration, and DTO mapping here.
- Put transaction boundaries here with `@Transactional`; use `readOnly = true` for reads.
- Detect missing data and domain conflicts and throw project-specific exceptions.
- Check affected-row counts and handle optimistic-lock conflicts explicitly.
- Avoid remote network calls inside database transactions unless the consistency tradeoff is intentional.
- Do not embed SQL strings or depend on Controller classes.

### Mapper interface

- Annotate with `@Mapper` unless mapper scanning is configured centrally.
- Define one typed method per XML statement.
- Use explicit parameter objects for multi-field queries. Use `@Param` only for a small, stable set of scalar parameters.
- Return typed records or affected-row counts for writes.
- Keep method IDs identical to the corresponding XML statement IDs.

### Mapper XML and SQL

- Place XML below `src/main/resources/mapper/` and match the interface's fully qualified name in `namespace`.
- Use `#{parameter}` binding. Never interpolate user-controlled values with `${...}`.
- List columns explicitly; avoid `SELECT *`.
- Define `resultMap` when mappings are non-trivial.
- Use `<where>`, `<set>`, `<trim>`, and `<foreach>` for safe dynamic SQL.
- Return generated keys deliberately with `useGeneratedKeys`/`keyProperty` or an explicit select-key strategy.

## Enforce API and data rules

- Keep REST resources under `/api/process-maps` unless an existing API contract says otherwise.
- Separate API DTOs from database records.
- Validate foreign keys and node/link relationships in ServiceImpl before writes when needed.
- Check affected-row counts for update/delete and treat zero rows as not found or conflict as appropriate.
- Use batch Mapper methods and `<foreach>` for multi-node position updates.
- Use optimistic locking for concurrent diagram edits when a version column exists.
- Convert exceptions through the shared global exception handler.
- Define pagination and stable ordering for unbounded collections.
- Keep logs free of credentials, tokens, personal data, and raw sensitive request bodies.
- Make retryable write operations idempotent when duplicate execution is plausible.

## Configure MyBatis

Use the project's actual package paths. Prefer settings equivalent to:

```yaml
mybatis:
  mapper-locations: classpath:/mapper/**/*.xml
  type-aliases-package: com.example.processmap.domain
  configuration:
    map-underscore-to-camel-case: true
```

Do not duplicate `@MapperScan` and individual `@Mapper` conventions without a project reason.

## Test and verify

- Test Controllers with mocked Service interfaces.
- Unit-test ServiceImpl with mocked Mappers.
- Integration-test Mapper XML against the configured test database.
- Add a context-startup test so invalid Mapper namespaces or statement mappings fail early.
- Test validation, authorization, not-found, conflict, rollback, affected-row, and concurrency paths.
- Run the backend wrapper test command and build before handoff.
- Apply `../review-fullstack-quality/SKILL.md` before handoff.
- Report changed files, SQL/schema assumptions, migration requirements, and commands run.

## Reject these patterns

- `Controller → Mapper` or `Controller → ServiceImpl` direct calls
- Service classes without an interface
- SQL annotations such as `@Select`, `@Insert`, `@Update`, or `@Delete`
- SQL strings assembled by Java concatenation
- `${...}` with request-controlled values
- JPA repositories or entities introduced for persistence
- Business rules implemented in Mapper XML
- Classes or methods without block/Javadoc comments
- Method implementations without pseudocode phase comments
- Mapper calls without an immediately preceding purpose comment
