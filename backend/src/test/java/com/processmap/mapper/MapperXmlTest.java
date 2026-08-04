package com.processmap.mapper;

import static org.assertj.core.api.Assertions.assertThatCode;

import java.io.InputStream;
import java.util.List;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.io.Resources;
import org.apache.ibatis.session.Configuration;
import org.junit.jupiter.api.Test;

/** Verifies every Mapper XML is well-formed and accepted by the MyBatis parser. */
class MapperXmlTest {
    /** Creates the stateless Mapper XML test fixture. */
    MapperXmlTest() {
        // 1. No shared mutable fixture is required.
    }

    /** Parses all Mapper resources without opening a database connection. */
    @Test
    void parsesEveryMapperResource() {
        // 1. Enumerate all Mapper resources owned by the backend.
        List<String> resources = List.of("mapper/AuthMapper.xml", "mapper/ProjectMapper.xml",
                "mapper/LockMapper.xml", "mapper/DiagramMapper.xml", "mapper/ProjectEventMapper.xml");
        // 2. Parse each resource with an independent MyBatis configuration.
        for (String resource : resources) {
            assertThatCode(() -> parse(resource)).as(resource).doesNotThrowAnyException();
        }
    }

    /** Parses one Mapper XML using MyBatis's DTD resolver and statement builder. */
    private void parse(String resource) throws Exception {
        // 1. Open the classpath resource and initialize a clean configuration.
        try (InputStream input = Resources.getResourceAsStream(resource)) {
            Configuration configuration = new Configuration();
            // 2. Build all statements, includes, result mappings, and parameter paths.
            new XMLMapperBuilder(input, configuration, resource, configuration.getSqlFragments()).parse();
        }
    }
}
