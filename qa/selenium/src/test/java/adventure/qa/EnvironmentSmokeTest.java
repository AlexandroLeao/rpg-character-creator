package adventure.qa;
import org.junit.jupiter.api.Test;
import org.openqa.selenium.By;
import static org.junit.jupiter.api.Assertions.*;
class EnvironmentSmokeTest {
    @Test void java21() { assertEquals(21, Runtime.version().feature()); }
    @Test void seleniumApiAvailable() { assertNotNull(By.id("af09-synthetic")); }
}
