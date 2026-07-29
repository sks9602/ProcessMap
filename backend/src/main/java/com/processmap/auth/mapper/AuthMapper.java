package com.processmap.auth.mapper;

import com.processmap.auth.domain.AuthRecords.RefreshGrant;
import com.processmap.auth.domain.AuthRecords.UserRecord;
import com.processmap.auth.domain.AuthRecords.UsrAccountRecord;
import java.time.LocalDateTime;
import org.apache.ibatis.annotations.Param;

/** Defines typed persistence operations for accounts and refresh sessions. */
public interface AuthMapper {
    /** @param email normalized email @return account or null */
    UserRecord selectUserByEmail(String email);

    /** @param email normalized login ID @return USR account including optional ProcessMap link */
    UsrAccountRecord selectUsrAccountByEmail(String email);

    /** @param userId account identifier @return account or null */
    UserRecord selectUserById(long userId);

    /** @return inserted USR row count */
    int insertUsrAccount(@Param("usrUid") String usrUid, @Param("email") String email,
                         @Param("userName") String userName, @Param("passwordHash") String passwordHash);

    /** @return activated existing USR row count */
    int activateUsrAccount(@Param("usrUid") String usrUid, @Param("userName") String userName,
                           @Param("passwordHash") String passwordHash);

    /** @return linked legacy internal-user row count */
    int linkInternalUserByEmail(@Param("usrUid") String usrUid, @Param("email") String email,
                                @Param("userName") String userName,
                                @Param("passwordHash") String passwordHash);

    /** @return inserted internal ProcessMap-user row count */
    int insertInternalUser(@Param("usrUid") String usrUid, @Param("email") String email,
                           @Param("userName") String userName,
                           @Param("passwordHash") String passwordHash);

    /** @return updated USR source-account row count */
    int updateUsrAccount(@Param("userId") long userId, @Param("userName") String userName,
                         @Param("passwordHash") String passwordHash);

    /** @return updated internal display-profile row count */
    int updateInternalUserProfile(@Param("userId") long userId, @Param("userName") String userName,
                                  @Param("passwordHash") String passwordHash);

    /** @return inserted row count */
    int insertAuthSession(@Param("userId") long userId, @Param("sessionFamilyId") String sessionFamilyId,
                          @Param("accessTokenJti") String accessTokenJti,
                          @Param("accessExpiresAt") LocalDateTime accessExpiresAt,
                          @Param("refreshExpiresAt") LocalDateTime refreshExpiresAt,
                          @Param("clientInstanceId") String clientInstanceId,
                          @Param("userAgent") String userAgent);

    /** @param sessionFamilyId stable session family @return generated session identifier */
    Long selectAuthSessionIdByFamily(String sessionFamilyId);

    /** @return one when the user's authentication session is active at the supplied time */
    int countActiveAuthSession(@Param("authSessionId") long authSessionId,
                               @Param("userId") long userId,
                               @Param("now") LocalDateTime now);

    /** @return updated row count */
    int updateAuthSessionAccess(@Param("authSessionId") long authSessionId,
                                @Param("accessTokenJti") String accessTokenJti,
                                @Param("accessExpiresAt") LocalDateTime accessExpiresAt,
                                @Param("lastUsedAt") LocalDateTime lastUsedAt);

    /** @return inserted row count */
    int insertRefreshToken(@Param("authSessionId") long authSessionId,
                           @Param("parentRefreshTokenId") Long parentRefreshTokenId,
                           @Param("tokenHash") String tokenHash, @Param("tokenJti") String tokenJti,
                           @Param("rotationNo") int rotationNo, @Param("expiresAt") LocalDateTime expiresAt);

    /** @param tokenHash opaque token hash @return active or historical refresh grant */
    RefreshGrant selectRefreshGrantByHash(String tokenHash);

    /** @return updated row count */
    int markRefreshTokenUsed(@Param("refreshTokenId") long refreshTokenId,
                             @Param("usedAt") LocalDateTime usedAt);

    /** @return updated row count */
    int revokeSession(@Param("authSessionId") long authSessionId,
                      @Param("reasonCode") String reasonCode,
                      @Param("revokedAt") LocalDateTime revokedAt);
}
