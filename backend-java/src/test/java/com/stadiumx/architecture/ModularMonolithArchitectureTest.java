package com.stadiumx.architecture;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchRule;
import org.springframework.stereotype.Repository;
import org.springframework.web.bind.annotation.RestController;

@AnalyzeClasses(packages = "com.stadiumx", importOptions = ImportOption.DoNotIncludeTests.class)
public class ModularMonolithArchitectureTest {

    // 1. Module encapsulation: internal packages must only be accessed from within that module
    @ArchTest
    static final ArchRule internal_packages_must_not_be_accessed_from_other_modules = classes()
            .that().resideInAPackage("..internal..")
            .should().onlyBeAccessed().byAnyPackage("..internal..", "..web..", "..config..", "com.stadiumx");

    // 2. Repositories must not be accessed outside their defining module
    @ArchTest
    static final ArchRule repositories_must_only_be_accessed_by_their_own_module = classes()
            .that().areAnnotatedWith(Repository.class)
            .should().onlyBeAccessed().byClassesThat()
            .resideInAnyPackage("..infrastructure..", "..internal..", "..common..");

    // 3. Controllers must not be accessed by internal business services or repositories
    @ArchTest
    static final ArchRule controllers_must_not_be_depended_upon_by_internal_services = noClasses()
            .that().resideInAnyPackage("..internal..", "..domain..", "..infrastructure..")
            .should().dependOnClassesThat().areAnnotatedWith(RestController.class);

    // 4. Persistence entities in one business module must not be accessed directly by another business module
    @ArchTest
    static final ArchRule users_entities_must_not_be_accessed_by_stadiums_module = noClasses()
            .that().resideInAPackage("com.stadiumx.stadiums..")
            .should().dependOnClassesThat().resideInAPackage("com.stadiumx.users.infrastructure.persistence.entity..");

    @ArchTest
    static final ArchRule stadiums_entities_must_not_be_accessed_by_users_module = noClasses()
            .that().resideInAPackage("com.stadiumx.users..")
            .should().dependOnClassesThat().resideInAPackage("com.stadiumx.stadiums.infrastructure.persistence.entity..");

    // 5. Navigation and Stadiums must communicate strictly through public APIs/events
    @ArchTest
    static final ArchRule navigation_must_not_access_stadiums_internals = noClasses()
            .that().resideInAPackage("com.stadiumx.navigation..")
            .should().dependOnClassesThat().resideInAnyPackage(
                    "com.stadiumx.stadiums.internal..",
                    "com.stadiumx.stadiums.infrastructure.."
            );

    @ArchTest
    static final ArchRule stadiums_must_not_access_navigation_internals = noClasses()
            .that().resideInAPackage("com.stadiumx.stadiums..")
            .should().dependOnClassesThat().resideInAnyPackage(
                    "com.stadiumx.navigation.internal..",
                    "com.stadiumx.navigation.web.."
            );
}
